import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/app-error.js";

/**
 * Wajibkan secret pada request event collector.
 * - Secret dibaca dari process.env (dimuat oleh config/env.ts).
 * - Endpoint TIDAK menerima event tanpa autentikasi.
 */
export function requireEventSecret(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const expected = process.env.MINECRAFT_EVENT_SECRET;

  if (!expected) {
    next(
      new AppError(
        503,
        "EVENT_SECRET_NOT_CONFIGURED",
        "MINECRAFT_EVENT_SECRET belum diatur — endpoint event nonaktif",
      ),
    );
    return;
  }

  const provided =
    req.header("x-event-secret") ??
    (req.header("authorization") ?? "").replace(/^Bearer\s+/i, "") ??
    "";

  if (provided !== expected) {
    next(new AppError(401, "UNAUTHORIZED", "Secret event tidak valid"));
    return;
  }

  next();
}