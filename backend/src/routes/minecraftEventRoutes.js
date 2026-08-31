import { Router } from "express";
import { env } from "../config/env.js";
import { postMinecraftEvents, postMinecraftServerInfo, } from "../controllers/minecraftEventController.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import { requireEventSecret } from "../middleware/requireEventSecret.js";
const router = Router();
const eventRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: env.EVENT_RATE_LIMIT,
});
// Urutan: rate limit → secret → controller
router.post("/events", eventRateLimiter, requireEventSecret, postMinecraftEvents);
// Server info (gamemode/difficulty/allow-cheats) dari companion
router.post("/server-info", eventRateLimiter, requireEventSecret, postMinecraftServerInfo);
export default router;
//# sourceMappingURL=minecraftEventRoutes.js.map