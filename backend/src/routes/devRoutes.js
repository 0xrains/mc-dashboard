import { Router } from "express";
import { postCollectorEvent } from "../controllers/collectorController.js";
import { postDevEvent } from "../controllers/devController.js";
const router = Router();
router.post("/events", postDevEvent);
router.post("/collector/events", postCollectorEvent);
export default router;
//# sourceMappingURL=devRoutes.js.map