import type { Request, Response } from "express";
import { pingServer } from "../services/minecraftPingService.js";

/**
 * GET /api/server/status — status Minecraft Bedrock server.
 * pingServer TIDAK pernah throw (offline → format konsisten).
 */
export async function getServerStatusHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const status = await pingServer();
  res.json(status);
}