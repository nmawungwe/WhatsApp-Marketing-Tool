// server/src/routes/session.ts
import { Router, Request, Response } from "express";

const router = Router();

// GET /api/session/status
router.get("/status", async (_req: Request, res: Response) => {
  res.json({ status: "check-socket" });
});

export default router;
