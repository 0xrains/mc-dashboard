import { Router } from "express";
import { getPlayerActivityHandler, getPlayerHandler, getPlayerStatsHandler, listOnlinePlayersHandler, listPlayersHandler, listRecentPlayersHandler, } from "../controllers/playerController.js";
const router = Router();
router.get("/", listPlayersHandler);
router.get("/online", listOnlinePlayersHandler);
router.get("/recent", listRecentPlayersHandler);
router.get("/:id/activity", getPlayerActivityHandler);
router.get("/:id/stats", getPlayerStatsHandler);
router.get("/:id", getPlayerHandler);
export default router;
//# sourceMappingURL=playerRoutes.js.map