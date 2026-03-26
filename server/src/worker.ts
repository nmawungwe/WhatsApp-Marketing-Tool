// server/src/worker.ts
import "dotenv/config";
import { Worker } from "bullmq";
import { redis } from "./lib/redis.js";
import { BaileysService } from "./services/baileys.service.js";
import { QueueService, MessageJobData } from "./services/queue.service.js";
import { CampaignService } from "./services/campaign.service.js";
import { createClient } from "redis";

const baileys = new BaileysService();
const queueService = new QueueService();
const campaignService = new CampaignService();

// Redis pub/sub for Socket.io communication
const publisher = createClient({ url: process.env.REDIS_URL || "redis://localhost:6379" });
await publisher.connect();

async function publish(event: string, data: any) {
  await publisher.publish("whatsapp-events", JSON.stringify({ event, data }));
}

// Baileys event handlers
baileys.on("qr", (qr: string) => {
  console.log("QR code received");
  publish("qr", { qr });
});

baileys.on("connected", (phoneNumber: string) => {
  console.log(`Connected as ${phoneNumber}`);
  publish("connection-status", { status: "connected", phoneNumber });
});

baileys.on("disconnected", (reason: number) => {
  console.log(`Disconnected: ${reason}`);
  publish("connection-status", { status: "disconnected", reason });
});

baileys.on("logged-out", () => {
  console.log("Logged out");
  publish("connection-status", { status: "logged-out" });
});

// Message worker
const worker = new Worker<MessageJobData>(
  "whatsapp-messages",
  async (job) => {
    const { campaignContactId, phone, message, imagePath, campaignId } = job.data;

    // Check daily cap
    if (!(await queueService.isUnderDailyCap())) {
      throw new Error("Daily message cap reached");
    }

    // Check if WhatsApp is connected
    if (!baileys.isConnected()) {
      if (campaignId) {
        await campaignService.updateStatus(campaignId, "paused");
        publish("campaign-update", { campaignId, status: "paused", reason: "WhatsApp disconnected" });
      }
      throw new Error("WhatsApp not connected");
    }

    // Update status to sending
    await campaignService.updateContactStatus(campaignContactId, "sending");
    publish("message-status", { campaignContactId, status: "sending" });

    // Random delay for human-like behavior (15-40 seconds)
    const delay = 15000 + Math.random() * 25000;
    await new Promise((resolve) => setTimeout(resolve, delay));

    try {
      // Send message
      if (imagePath) {
        await baileys.sendImageMessage(phone, imagePath, message);
      } else {
        await baileys.sendTextMessage(phone, message);
      }

      // Update status
      await campaignService.updateContactStatus(campaignContactId, "sent");
      await queueService.incrementDailyCount();

      if (campaignId) {
        await campaignService.incrementSentCount(campaignId);

        // Check if campaign is complete
        const campaign = await campaignService.getById(campaignId);
        if (campaign && campaign.sentCount >= campaign.totalContacts) {
          await campaignService.updateStatus(campaignId, "completed");
          publish("campaign-update", { campaignId, status: "completed" });
        }
      }

      publish("message-status", { campaignContactId, status: "sent" });
    } catch (error: any) {
      await campaignService.updateContactStatus(
        campaignContactId,
        "failed",
        error.message
      );
      publish("message-status", {
        campaignContactId,
        status: "failed",
        error: error.message,
      });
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
