import { Router } from "express";
import { getServerStatusHandler } from "../controllers/minecraftController.js";
import { getServerHandler, getServerHistoryHandler, getServerResourcesHandler, getServerSummaryHandler, } from "../controllers/serverController.js";
const router = Router();
router.get("/", getServerHandler);
router.get("/history", getServerHistoryHandler);
router.get("/summary", getServerSummaryHandler);
router.get("/resources", getServerResourcesHandler);
router.get("/status", getServerStatusHandler);
export default router;
//# sourceMappingURL=serverRoutes.js.map