import { AppError } from "../lib/app-error.js";
import { logger } from "../utils/logger.js";
/**
 * Handler 404 — respons JSON konsisten untuk resource yang tidak ditemukan.
 */
export function notFoundHandler(_req, res) {
    const body = {
        error: { code: "NOT_FOUND", message: "Resource tidak ditemukan" },
    };
    res.status(404).json(body);
}
/**
 * Centralized error handler.
 * - AppError → status & code dari exception.
 * - Error lain → 500 generic (detail tidak di-expose ke client).
 */
export function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
        const body = {
            error: { code: err.code, message: err.message },
        };
        res.status(err.statusCode).json(body);
        return;
    }
    // Body-parser errors (express.json/urlencoded)
    if (err !== null && typeof err === "object" && "type" in err) {
        const bodyErr = err;
        if (bodyErr.type === "entity.too.large") {
            res.status(413).json({
                error: {
                    code: "PAYLOAD_TOO_LARGE",
                    message: "Payload terlalu besar",
                },
            });
            return;
        }
        if (bodyErr.type === "entity.parse.failed") {
            res.status(400).json({
                error: { code: "INVALID_JSON", message: "JSON tidak valid" },
            });
            return;
        }
    }
    logger.error("Unhandled error", err);
    const body = {
        error: {
            code: "INTERNAL_ERROR",
            message: "Terjadi kesalahan internal",
        },
    };
    res.status(500).json(body);
}
//# sourceMappingURL=errorHandler.js.map