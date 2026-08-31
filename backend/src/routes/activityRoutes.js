import { Router } from "express";
import { getActivityHandler } from "../controllers/activityController.js";
const router = Router();
router.get("/", getActivityHandler);
export default router;
//# sourceMappingURL=activityRoutes.js.map