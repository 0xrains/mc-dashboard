import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.js";

/**
 * Request logging middleware — mencatat method, URL, status, dan durasi.
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startAt = Date.now();

  res.on("finish", () => {
    const durationMs = Date.now() - startAt;
    logger.info(
      `${req.method} ${req.originalUrl} → ${res.statusCode} (${durationMs}ms)`,
    );
  });

  next();
}