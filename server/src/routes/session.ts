// server/src/routes/session.ts
import { Router } from "express";
import { asyncHandler } from "../lib/http.js";
import { redis } from "../lib/redis.js";
import {
  CONNECTION_STATE_KEY,
  defaultConnectionState,
  type ConnectionState,
} from "../lib/session-state.js";

const router = Router();

// GET /api/session/status
router.get("/status", asyncHandler(async (_req, res) => {
  const rawState = await redis.get(CONNECTION_STATE_KEY);

  if (!rawState) {
    res.json(defaultConnectionState);
    return;
  }

  try {
    res.json(JSON.parse(rawState) as ConnectionState);
  } catch {
    res.json(defaultConnectionState);
  }
}));

export default router;
