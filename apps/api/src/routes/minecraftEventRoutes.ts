import { Router } from "express";
import { env } from "../config/env.js";
import { postMinecraftEvents } from "../controllers/minecraftEventController.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import { requireEventSecret } from "../middleware/requireEventSecret.js";

const router = Router();

const eventRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: env.EVENT_RATE_LIMIT,
});

// Urutan: rate limit → secret → controller
router.post("/events", eventRateLimiter, requireEventSecret, postMinecraftEvents);

export default router;