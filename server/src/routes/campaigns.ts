import { Router } from "express";
import { type CampaignStatus } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import path from "path";
import { z } from "zod";
import { CampaignService } from "../services/campaign.service.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { config } from "../config.js";
import { QueueService } from "../services/queue.service.js";

const router = Router();
const campaignService = new CampaignService();
const queueService = new QueueService();

const allowedImageTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
} as const;

fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: config.uploadDir,
  filename: (_req, file, cb) => {
    const extension =
      allowedImageTypes[file.mimetype as keyof typeof allowedImageTypes] ??
      path.extname(file.originalname).toLowerCase();
    const uniqueName = `${crypto.randomUUID()}${extension}`;
    cb(null, uniqueName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!Object.keys(allowedImageTypes).includes(file.mimetype)) {
      cb(new ApiError(400, "Only JPEG, PNG, and WebP images are allowed"));
      return;
    }

    cb(null, true);
  },
});

const idParamsSchema = z.object({
  id: z.string().min(1),
});

const createCampaignSchema = z.object({
  name: z.string().trim().min(1).max(120),
  messageTemplate: z.string().trim().min(1).max(4096),
  contactIds: z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }

      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    },
    z.array(z.string().min(1)).min(1).max(500)
  ),
});

async function startCampaignDispatch(
  campaignId: string,
  allowedStatuses: CampaignStatus[]
) {
  const campaign = await campaignService.getById(campaignId);

  if (!campaign) {
    throw new ApiError(404, "Campaign not found");
  }

  if (!allowedStatuses.includes(campaign.status)) {
    throw new ApiError(409, `Cannot send campaign with status: ${campaign.status}`);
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

  if (messages.length === 0) {
    throw new ApiError(409, "No queued or failed recipients remain for this campaign");
  }

  await queueService.enqueueCampaign(campaign.id, messages, campaign.imagePath ?? undefined);
  await campaignService.updateStatus(campaign.id, "sending");

  return { queued: messages.length };
}

// GET /api/campaigns
router.get("/", asyncHandler(async (_req, res) => {
  const campaigns = await campaignService.getAll();
  res.json({ campaigns });
}));

// GET /api/campaigns/:id
router.get("/:id", asyncHandler(async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const campaign = await campaignService.getById(id);
  if (!campaign) {
    throw new ApiError(404, "Campaign not found");
  }
  res.json({ campaign });
}));

// POST /api/campaigns
router.post(
  "/",
  upload.single("image"),
  asyncHandler(async (req, res) => {
    const { name, messageTemplate, contactIds } = createCampaignSchema.parse(req.body);

    const campaign = await campaignService.create({
      name,
      messageTemplate,
      imagePath: req.file ? path.join(config.uploadDir, req.file.filename) : undefined,
      contactIds,
    });

    res.status(201).json({ campaign });
  })
);

// POST /api/campaigns/:id/send
router.post("/:id/send", asyncHandler(async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const { queued } = await startCampaignDispatch(id, ["draft", "paused"]);
  res.json({ message: "Campaign sending started", queued });
}));

// POST /api/campaigns/:id/pause
router.post("/:id/pause", asyncHandler(async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const campaign = await campaignService.getById(id);

  if (!campaign) {
    throw new ApiError(404, "Campaign not found");
  }

  if (campaign.status !== "sending") {
    throw new ApiError(409, `Cannot pause campaign with status: ${campaign.status}`);
  }

  await campaignService.updateStatus(id, "paused");
  const removed = await queueService.removePendingJobsForCampaign(id);
  res.json({ message: "Campaign paused", removed });
}));

// POST /api/campaigns/:id/resume
router.post("/:id/resume", asyncHandler(async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const { queued } = await startCampaignDispatch(id, ["paused"]);
  res.json({ message: "Campaign resumed", queued });
}));

export default router;
