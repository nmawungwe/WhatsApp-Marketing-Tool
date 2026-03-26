import { Router, Request, Response } from "express";
import multer from "multer";
import path from "path";
import { CampaignService } from "../services/campaign.service.js";

const router = Router();
const campaignService = new CampaignService();

const storage = multer.diskStorage({
  destination: path.join(process.cwd(), "uploads"),
  filename: (_req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 16 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    cb(null, allowed.includes(file.mimetype));
  },
});

// GET /api/campaigns
router.get("/", async (_req: Request, res: Response) => {
  const campaigns = await campaignService.getAll();
  res.json({ campaigns });
});

// GET /api/campaigns/:id
router.get("/:id", async (req: Request, res: Response) => {
  const campaign = await campaignService.getById(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }
  res.json({ campaign });
});

// POST /api/campaigns
router.post(
  "/",
  upload.single("image"),
  async (req: Request, res: Response) => {
    const { name, messageTemplate, contactIds } = req.body;

    if (!name || !messageTemplate || !contactIds) {
      res
        .status(400)
        .json({ error: "name, messageTemplate, and contactIds are required" });
      return;
    }

    const parsedContactIds =
      typeof contactIds === "string" ? JSON.parse(contactIds) : contactIds;

    const campaign = await campaignService.create({
      name,
      messageTemplate,
      imagePath: req.file?.path,
      contactIds: parsedContactIds,
    });

    res.status(201).json({ campaign });
  }
);

// POST /api/campaigns/:id/pause
router.post("/:id/pause", async (req: Request, res: Response) => {
  await campaignService.updateStatus(req.params.id, "paused");
  res.json({ message: "Campaign paused" });
});

// POST /api/campaigns/:id/resume
router.post("/:id/resume", async (req: Request, res: Response) => {
  await campaignService.updateStatus(req.params.id, "sending");
  res.json({ message: "Campaign resumed" });
});

export default router;
