import type { NextFunction, Request, Response } from "express";
import type { MinecraftCollectorEvent } from "@tomodaki/shared";
import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { processCollectorEvent } from "../services/collectorService.js";

const collectorEventSchema = z.object({
  id: z.string().optional(),
  type: z.enum([
    "join",
    "leave",
    "spawn",
    "respawn",
    "dimension_change",
    "death",
    "player_kill",
    "mob_kill",
  ]),
  player: z.object({
    name: z.string().min(1),
    xuid: z.string().nullable().optional(),
  }),
  timestamp: z.number().optional(),
  dimension: z.string().optional(),
  initialSpawn: z.boolean().optional(),
  cause: z.string().optional(),
  targetPlayer: z
    .object({
      name: z.string().min(1),
      xuid: z.string().nullable().optional(),
    })
    .optional(),
  mobType: z.string().optional(),
  fromDimension: z.string().optional(),
  toDimension: z.string().optional(),
});

/**
 * POST /api/dev/collector/events — endpoint DEVELOPMENT untuk menguji
 * pipeline collector (simulasi event dari Behavior Pack → database + socket).
 * Akan digantikan endpoint aman (`/api/minecraft/events`) pada TASK 17.
 */
export async function postCollectorEvent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const parsed = collectorEventSchema.safeParse(req.body);

  if (!parsed.success) {
    next(
      new AppError(
        400,
        "VALIDATION_ERROR",
        "Payload collector event tidak valid",
      ),
    );
    return;
  }

  const event: MinecraftCollectorEvent = {
    id: parsed.data.id,
    type: parsed.data.type,
    player: {
      name: parsed.data.player.name,
      xuid: parsed.data.player.xuid ?? null,
    },
    timestamp: parsed.data.timestamp ?? Date.now(),
    dimension: parsed.data.dimension ?? null,
    initialSpawn: parsed.data.initialSpawn,
    cause: parsed.data.cause ?? null,
    targetPlayer: parsed.data.targetPlayer
      ? {
          name: parsed.data.targetPlayer.name,
          xuid: parsed.data.targetPlayer.xuid ?? null,
        }
      : null,
    mobType: parsed.data.mobType ?? null,
    fromDimension: parsed.data.fromDimension ?? null,
    toDimension: parsed.data.toDimension ?? null,
  };

  try {
    await processCollectorEvent(event);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}