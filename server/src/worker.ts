// server/src/worker.ts
import "dotenv/config";
import { UnrecoverableError, Worker } from "bullmq";
import { redis } from "./lib/redis.js";
import { BaileysService } from "./services/baileys.service.js";
import { QueueService, MessageJobData } from "./services/queue.service.js";
import { CampaignService } from "./services/campaign.service.js";
import { createClient } from "redis";
import {
  CONNECTION_STATE_KEY,
  defaultConnectionState,
  type ConnectionState,
} from "./lib/session-state.js";
import { config } from "./config.js";

const baileys = new BaileysService();
const queueService = new QueueService();
const campaignService = new CampaignService();

// Redis pub/sub for Socket.io communication
const publisher = createClient({ url: config.REDIS_URL });
await publisher.connect();

await publisher.set(CONNECTION_STATE_KEY, JSON.stringify(defaultConnectionState));

async function updateConnectionState(state: ConnectionState) {
  await publisher.set(CONNECTION_STATE_KEY, JSON.stringify(state));
}

async function publish(event: string, data: unknown) {
  await publisher.publish("whatsapp-events", JSON.stringify({ event, data }));

  if (event === "qr") {
    await updateConnectionState({ status: "waiting-qr", ...(data as { qr: string }) });
    return;
  }

  if (event === "connection-status") {
    await updateConnectionState(data as ConnectionState);
  }
}

// Baileys event handlers
baileys.on("qr", (qr: string) => {
  console.log("QR code received");
  void publish("qr", { qr }).catch((error) => {
    console.error("Failed to publish QR event:", error);
  });
});

baileys.on("connected", (phoneNumber: string) => {
  console.log(`Connected as ${phoneNumber}`);
  void publish("connection-status", { status: "connected", phoneNumber }).catch((error) => {
    console.error("Failed to publish connection event:", error);
  });
});

baileys.on("disconnected", (reason: number) => {
  console.log(`Disconnected: ${reason}`);
  void publish("connection-status", { status: "disconnected", reason }).catch((error) => {
    console.error("Failed to publish disconnect event:", error);
  });
});

baileys.on("logged-out", () => {
  console.log("Logged out");
  void publish("connection-status", { status: "logged-out" }).catch((error) => {
    console.error("Failed to publish logout event:", error);
  });
});

// Message worker
const worker = new Worker<MessageJobData>(
  "whatsapp-messages",
  async (job) => {
    const { campaignContactId, phone, message, imagePath, campaignId } = job.data;

    if (campaignId) {
      const campaign = await campaignService.getById(campaignId);
      if (!campaign) {
        throw new Error("Campaign not found");
      }

      if (campaign.status !== "sending") {
        await campaignService.updateContactStatus(campaignContactId, "queued");
        await publish("message-status", { campaignContactId, status: "queued" });
        return;
      }
    }

    // Check if WhatsApp is connected
    if (!baileys.isConnected()) {
      if (campaignId) {
        await campaignService.updateContactStatus(campaignContactId, "queued");
        await campaignService.updateStatus(campaignId, "paused");
        await queueService.removePendingJobsForCampaign(campaignId);
        await publish("message-status", { campaignContactId, status: "queued" });
        await publish("campaign-update", {
          campaignId,
          status: "paused",
          reason: "WhatsApp disconnected",
        });
      }
      return;
    }

    // Reserve a daily cap slot before sending so parallel workers cannot overshoot.
    if (!(await queueService.reserveDailyMessageSlot())) {
      if (campaignId) {
        await campaignService.updateContactStatus(campaignContactId, "queued");
        await campaignService.updateStatus(campaignId, "paused");
        await queueService.removePendingJobsForCampaign(campaignId);
        await publish("message-status", { campaignContactId, status: "queued" });
        await publish("campaign-update", {
          campaignId,
          status: "paused",
          reason: "Daily message cap reached",
        });
      }
      return;
    }

    // Update status to sending
    await campaignService.updateContactStatus(campaignContactId, "sending");
    await publish("message-status", { campaignContactId, status: "sending" });

    let deliveryAttempted = false;

    try {
      // Send message
      if (imagePath) {
        await baileys.sendImageMessage(phone, imagePath, message);
      } else {
        await baileys.sendTextMessage(phone, message);
      }
      deliveryAttempted = true;

      // Update status
      await campaignService.updateContactStatus(campaignContactId, "sent");

      if (campaignId) {
        await campaignService.incrementSentCount(campaignId);
        const completedCampaign = await campaignService.syncCompletionStatus(campaignId);
        if (completedCampaign?.status === "completed") {
          await publish("campaign-update", { campaignId, status: "completed" });
        }
      }

      await publish("message-status", { campaignContactId, status: "sent" });
    } catch (error: any) {
      if (deliveryAttempted) {
        console.error("Message sent but bookkeeping failed:", error);
        throw new UnrecoverableError(
          "Message sent but bookkeeping failed; refusing to retry automatically"
        );
      }

      await queueService.releaseDailyMessageSlot();

      const maxAttempts =
        typeof job.opts.attempts === "number" ? job.opts.attempts : 1;
      const willRetry = job.attemptsMade + 1 < maxAttempts;
      const nextStatus = willRetry ? "queued" : "failed";

      await campaignService.updateContactStatus(
        campaignContactId,
        nextStatus,
        error.message
      );
      await publish("message-status", {
        campaignContactId,
        status: nextStatus,
        error: error.message,
      });

      if (!willRetry && campaignId) {
        const completedCampaign = await campaignService.syncCompletionStatus(campaignId);
        if (completedCampaign?.status === "completed") {
          await publish("campaign-update", { campaignId, status: "completed" });
        }
      }

      throw error;
    }
  },
  {
    connection: redis,
    concurrency: 1,
  }
);

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

worker.on("completed", (job) => {
  console.log(`Job ${job.id} completed`);
});

// Start Baileys
console.log("Starting WhatsApp worker...");
await baileys.initialize();
console.log("WhatsApp worker started. Waiting for QR code scan...");
