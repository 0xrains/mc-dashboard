import type { NextFunction, Request, Response } from "express";
import type { ApiErrorBody } from "@tomodaki/shared";
import { AppError } from "../lib/app-error.js";
import { logger } from "../utils/logger.js";

/**
 * Handler 404 — respons JSON konsisten untuk resource yang tidak ditemukan.
 */
export function notFoundHandler(_req: Request, res: Response): void {
  const body: ApiErrorBody = {
    error: { code: "NOT_FOUND", message: "Resource tidak ditemukan" },
  };
  res.status(404).json(body);
}

/**
 * Centralized error handler.
 * - AppError → status & code dari exception.
 * - Error lain → 500 generic (detail tidak di-expose ke client).
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const body: ApiErrorBody = {
      error: { code: err.code, message: err.message },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  // Body-parser errors (express.json/urlencoded)
  if (err !== null && typeof err === "object" && "type" in err) {
    const bodyErr = err as { type?: string };
    if (bodyErr.type === "entity.too.large") {
      res.status(413).json({
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "Payload terlalu besar",
        },
      } satisfies ApiErrorBody);
      return;
    }
    if (bodyErr.type === "entity.parse.failed") {
      res.status(400).json({
        error: { code: "INVALID_JSON", message: "JSON tidak valid" },
      } satisfies ApiErrorBody);
      return;
    }
  }

  logger.error("Unhandled error", err);
  const body: ApiErrorBody = {
    error: {
      code: "INTERNAL_ERROR",
      message: "Terjadi kesalahan internal",
    },
  };
  res.status(500).json(body);
}