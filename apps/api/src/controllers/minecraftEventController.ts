import type { NextFunction, Request, Response } from "express";
import type { MinecraftCollectorEvent } from "@tomodaki/shared";
import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { logger } from "../utils/logger.js";
import { processCollectorEvent } from "../services/collectorService.js";
import {
  isProcessed,
  markProcessed,
} from "../services/processedEventService.js";

// ---------------------------------------------------------------------------
// Validasi & rentang timestamp
// ---------------------------------------------------------------------------
const MAX_TIMESTAMP_AGE_MS = 5 * 60 * 1000; // 5 menit ke belakang
const MAX_TIMESTAMP_FUTURE_MS = 60 * 1000; // 1 menit ke depan

const minecraftEventSchema = z.object({
  id: z.string().min(1).optional(),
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
  timestamp: z.number(),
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
 * POST /api/minecraft/events
 *
 * Secure endpoint untuk menerima event dari Minecraft Behavior Pack.
 * Dilindungi oleh: rate limit → secret auth → validasi → timestamp → dedup → proses.
 */
export async function postMinecraftEvents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // 1. Validasi body
  const parsed = minecraftEventSchema.safeParse(req.body);

  if (!parsed.success) {
    logger.warn("Event ingestion: payload tidak valid", {
      errors: parsed.error.flatten().fieldErrors,
    });
    next(
      new AppError(400, "VALIDATION_ERROR", "Payload event tidak valid"),
    );
    return;
  }

  const data = parsed.data;

  // 2. Validasi timestamp
  const now = Date.now();
  if (
    data.timestamp < now - MAX_TIMESTAMP_AGE_MS ||
    data.timestamp > now + MAX_TIMESTAMP_FUTURE_MS
  ) {
    logger.warn("Event ingestion: timestamp di luar rentang", {
      timestamp: data.timestamp,
    });
    next(
      new AppError(
        400,
        "INVALID_TIMESTAMP",
        "Timestamp event di luar rentang yang diizinkan",
      ),
    );
    return;
  }

  // 3. Bangun event object
  const event: MinecraftCollectorEvent = {
    id: data.id,
    type: data.type,
    player: { name: data.player.name, xuid: data.player.xuid ?? null },
    timestamp: data.timestamp,
    dimension: data.dimension ?? null,
    initialSpawn: data.initialSpawn,
    cause: data.cause ?? null,
    targetPlayer: data.targetPlayer
      ? { name: data.targetPlayer.name, xuid: data.targetPlayer.xuid ?? null }
      : null,
    mobType: data.mobType ?? null,
    fromDimension: data.fromDimension ?? null,
    toDimension: data.toDimension ?? null,
  };

  // 4. Duplicate protection (berdasarkan event id)
  if (event.id && (await isProcessed(event.id))) {
    logger.info("Event ingestion: duplicate event di-skip", { id: event.id });
    res.json({ ok: true, deduped: true });
    return;
  }

  // 5. Proses event
  try {
    await processCollectorEvent(event);
  } catch (error) {
    logger.error("Event ingestion: gagal memproses event", {
      type: event.type,
      error: String(error),
    });
    next(error);
    return;
  }

  // 6. Tandai sudah diproses
  if (event.id) {
    await markProcessed(event.id);
  }

  logger.info("Event ingestion: event diproses", {
    type: event.type,
    player: event.player.name,
    id: event.id,
  });

  res.json({ ok: true, deduped: false });
}