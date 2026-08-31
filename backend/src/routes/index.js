import { Router } from "express";
import { env } from "../config/env.js";
import activityRoutes from "./activityRoutes.js";
import devRoutes from "./devRoutes.js";
import healthRoutes from "./healthRoutes.js";
import leaderboardRoutes from "./leaderboardRoutes.js";
import minecraftEventRoutes from "./minecraftEventRoutes.js";
import playerRoutes from "./playerRoutes.js";
import serverRoutes from "./serverRoutes.js";
const router = Router();
router.use("/health", healthRoutes);
router.use("/server", serverRoutes);
router.use("/minecraft", minecraftEventRoutes);
router.use("/players", playerRoutes);
router.use("/activity", activityRoutes);
router.use("/leaderboards", leaderboardRoutes);
// Endpoint development hanya aktif saat NODE_ENV=development
if (env.NODE_ENV === "development") {
    router.use("/dev", devRoutes);
}
export default router;
//# sourceMappingURL=index.js.map