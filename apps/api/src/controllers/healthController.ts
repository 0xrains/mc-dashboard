import type { Request, Response } from "express";

/**
 * GET /api/health — status dasar aplikasi.
 * Akan diperluas dengan status service (db, pterodactyl, minecraft) pada TASK 49.
 */
export function getHealth(_req: Request, res: Response): void {
  res.json({ status: "ok" });
}