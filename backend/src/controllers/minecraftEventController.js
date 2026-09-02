import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { logger } from "../utils/logger.js";
import { processCollectorEvent } from "../services/collectorService.js";
import { isProcessed, markProcessed, } from "../services/processedEventService.js";
import { updateServerConfig, } from "../services/serverConfigService.js";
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
        "xp_update",
        "item_collect",
        "world_day",
    ]),
    player: z
        .object({
        name: z.string().min(1),
        xuid: z.string().nullable().optional(),
        role: z.string().optional(),
    })
        .optional(),
    day: z.number().int().min(0).optional(),
    timestamp: z.number(),
    dimension: z.string().nullable().optional(),
    initialSpawn: z.boolean().nullable().optional(),
    cause: z.string().nullable().optional(),
    targetPlayer: z
        .object({
        name: z.string().min(1),
        xuid: z.string().nullable().optional(),
    })
        .nullable()
        .optional(),
    mobType: z.string().nullable().optional(),
    fromDimension: z.string().nullable().optional(),
    toDimension: z.string().nullable().optional(),
    // xp_update
    level: z.number().int().min(0).nullable().optional(),
    xpProgress: z.number().int().min(0).max(100).nullable().optional(),
    // item_collect
    itemStatKey: z.string().nullable().optional(),
    count: z.number().int().min(0).nullable().optional(),
}).refine((data) => data.type === "world_day" || (data.player?.name), {
    message: "Player name wajib untuk tipe event selain world_day",
});
/**
 * POST /api/minecraft/events
 *
 * Secure endpoint untuk menerima event dari Minecraft Behavior Pack.
 * Dilindungi oleh: rate limit → secret auth → validasi → timestamp → dedup → proses.
 */
export async function postMinecraftEvents(req, res, next) {
    // 1. Validasi body
    const parsed = minecraftEventSchema.safeParse(req.body);
    if (!parsed.success) {
        logger.warn("Event ingestion: payload tidak valid", {
            errors: parsed.error.flatten().fieldErrors,
        });
        next(new AppError(400, "VALIDATION_ERROR", "Payload event tidak valid"));
        return;
    }
    const data = parsed.data;
    // 2. Validasi timestamp
    const now = Date.now();
    if (data.timestamp < now - MAX_TIMESTAMP_AGE_MS ||
        data.timestamp > now + MAX_TIMESTAMP_FUTURE_MS) {
        logger.warn("Event ingestion: timestamp di luar rentang", {
            timestamp: data.timestamp,
        });
        next(new AppError(400, "INVALID_TIMESTAMP", "Timestamp event di luar rentang yang diizinkan"));
        return;
    }
    // 3. Bangun event object
    const event = {
        id: data.id,
        type: data.type,
        player: data.player ? { name: data.player.name, xuid: data.player.xuid ?? null, role: data.player.role ?? null } : null,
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
        level: data.level ?? null,
        xpProgress: data.xpProgress ?? null,
        itemStatKey: data.itemStatKey ?? null,
        count: data.count ?? null,
        day: data.day ?? null,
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
    }
    catch (error) {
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
        player: event.player?.name ?? null,
        id: event.id,
    });
    res.json({ ok: true, deduped: false });
}
// ---------------------------------------------------------------------------
// POST /api/minecraft/server-info
// ---------------------------------------------------------------------------
const serverInfoSchema = z.object({
    difficulty: z.string().max(32).nullable().optional(),
    gamemode: z.string().max(32).nullable().optional(),
    allowCheats: z.boolean().nullable().optional(),
});
/**
 * POST /api/minecraft/server-info
 *
 * Secure endpoint untuk menerima konfigurasi server (gamemode, difficulty,
 * allow-cheats) yang dibaca Companion dari `server.properties`. Dilindungi
 * oleh rate limit + secret auth (sama seperti /events).
 */
export async function postMinecraftServerInfo(req, res, next) {
    const parsed = serverInfoSchema.safeParse(req.body);
    if (!parsed.success) {
        logger.warn("Server info: payload tidak valid", {
            errors: parsed.error.flatten().fieldErrors,
        });
        next(new AppError(400, "VALIDATION_ERROR", "Payload server info tidak valid"));
        return;
    }
    await updateServerConfig(parsed.data);
    res.json({ ok: true });
}
//# sourceMappingURL=minecraftEventController.js.map