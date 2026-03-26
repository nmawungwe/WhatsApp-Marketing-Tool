// server/src/index.ts
import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { setupSocket } from "./socket.js";
import contactsRouter from "./routes/contacts.js";
import campaignsRouter from "./routes/campaigns.js";
import sessionRouter from "./routes/session.js";
import { QueueService } from "./services/queue.service.js";
import { config } from "./config.js";
import { asyncHandler, errorHandler } from "./lib/http.js";

const app = express();
const httpServer = createServer(app);

// Socket.io
setupSocket(httpServer);

// Middleware
app.disable("x-powered-by");
app.use(cors({ origin: config.allowedOrigins }));
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: true, limit: "256kb" }));

// Routes
app.use("/api/contacts", contactsRouter);
app.use("/api/campaigns", campaignsRouter);
app.use("/api/session", sessionRouter);

// Health check
app.get("/api/health", asyncHandler(async (_req, res) => {
  const queueService = new QueueService();
  const dailyCount = await queueService.getDailyMessageCount();
  res.json({ status: "ok", dailyMessageCount: dailyCount });
}));

app.use(errorHandler);

httpServer.listen(config.PORT, () => {
  console.log(`API server running on port ${config.PORT}`);
});
