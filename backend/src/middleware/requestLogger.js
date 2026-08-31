import { logger } from "../utils/logger.js";
/**
 * Request logging middleware — mencatat method, URL, status, dan durasi.
 */
export function requestLogger(req, res, next) {
    const startAt = Date.now();
    res.on("finish", () => {
        const durationMs = Date.now() - startAt;
        logger.info(`${req.method} ${req.originalUrl} → ${res.statusCode} (${durationMs}ms)`);
    });
    next();
}
//# sourceMappingURL=requestLogger.js.map