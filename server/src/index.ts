// server/src/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { createServer } from "http";
import { setupSocket } from "./socket.js";
import contactsRouter from "./routes/contacts.js";
import campaignsRouter from "./routes/campaigns.js";
import sessionRouter from "./routes/session.js";
import { QueueService } from "./services/queue.service.js";
import { CampaignService } from "./services/campaign.service.js";

const app = express();
const httpServer = createServer(app);

// Socket.io
const io = setupSocket(httpServer);

// Middleware
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Routes
app.use("/api/contacts", contactsRouter);
app.use("/api/campaigns", campaignsRouter);
app.use("/api/session", sessionRouter);

// Health check
app.get("/api/health", async (_req, res) => {
  const queueService = new QueueService();
  const dailyCount = await queueService.getDailyMessageCount();
  res.json({ status: "ok", dailyMessageCount: dailyCount });
});

// Campaign send endpoint - wires queue to campaigns
app.post("/api/campaigns/:id/send", async (req, res) => {
  const campaignService = new CampaignService();
  const queueService = new QueueService();

  const campaign = await campaignService.getById(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }

  if (campaign.status !== "draft" && campaign.status !== "paused") {
    res.status(400).json({ error: `Cannot send campaign with status: ${campaign.status}` });
    return;
  }

  const messages = campaign.campaignContacts
    .filter((cc) => cc.deliveryStatus === "queued" || cc.deliveryStatus === "failed")
    .map((cc) => ({
      campaignContactId: cc.id,
      phone: cc.contact.phone,
      message: campaignService.personalizeMessage(
        campaign.messageTemplate,
        cc.contact.name
      ),
    }));

  await queueService.enqueueCampaign(campaign.id, messages, campaign.imagePath ?? undefined);
  await campaignService.updateStatus(campaign.id, "sending");

  res.json({ message: "Campaign sending started", queued: messages.length });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
});
