import { prisma } from "../lib/prisma.js";
import { findOrCreatePlayer, setPlayerOffline, setPlayerOnline, updatePlayerDimension, } from "./playerService.js";
import { startPlayerSession, finishPlayerSession } from "./sessionService.js";
import { createPlayerEvent } from "./eventService.js";
import { incrementDeath, incrementItem, incrementJoin, incrementMobKill, incrementPlaytime, incrementPlayerKill, updateXP, } from "./statsService.js";
// ===========================================================================
// COMPOSITE OPERATIONS
// ---------------------------------------------------------------------------
// Setiap handler membungkus beberapa operasi service dalam SATU transaksi
// (prisma.$transaction). Jika satu langkah gagal, SEMUA dibatalkan (rollback),
// sehingga konsistensi database terjaga.
// ===========================================================================
/**
 * Flow lengkap player join:
 * 1. findOrCreatePlayer      (Player)
 * 2. setPlayerOnline         (Player)
 * 3. incrementJoin           (PlayerStats.joins + 1)
 * 4. startPlayerSession      (PlayerSession)
 * 5. createPlayerEvent       (join)
 */
export async function handlePlayerJoin(xuid, name, role) {
    return prisma.$transaction(async (tx) => {
        const player = await findOrCreatePlayer(tx, xuid, name, role);
        await setPlayerOnline(tx, player.id);
        await incrementJoin(tx, player.id);
        const session = await startPlayerSession(tx, player.id);
        await createPlayerEvent(tx, {
            playerId: player.id,
            type: "join",
            dimension: "unknown",
        });
        return { player, session };
    });
}
/**
 * Flow lengkap player leave:
 * 1. setPlayerOffline        (Player)
 * 2. updatePlayerDimension   (Player â†’ unknown)
 * 3. finishPlayerSession     (PlayerSession â€” hitung playtime)
 * 4. createPlayerEvent       (leave)
 */
export async function handlePlayerLeave(playerId) {
    return prisma.$transaction(async (tx) => {
        const player = await setPlayerOffline(tx, playerId);
        await updatePlayerDimension(tx, playerId, "unknown");
        const session = await finishPlayerSession(tx, playerId);
        // Akumulasikan playtime sesi ke statistik kumulatif player.
        await incrementPlaytime(tx, playerId, session.playtimeSeconds ?? 0);
        await createPlayerEvent(tx, {
            playerId,
            type: "leave",
            dimension: "unknown",
        });
        return { player, session };
    });
}
/**
 * Flow spawn / respawn:
 * 1. updatePlayerDimension   (Player)
 * 2. createPlayerEvent       (spawn | respawn)
 */
export async function handlePlayerSpawn(playerId, dimension, isRespawn) {
    return prisma.$transaction(async (tx) => {
        await updatePlayerDimension(tx, playerId, dimension);
        await createPlayerEvent(tx, {
            playerId,
            type: isRespawn ? "respawn" : "spawn",
            dimension,
        });
    });
}
/**
 * Flow dimension change:
 * 1. updatePlayerDimension   (Player)
 * 2. createPlayerEvent       (dimension_change, metadata fromâ†’to)
 */
export async function handlePlayerDimensionChange(playerId, toDimension, fromDimension) {
    return prisma.$transaction(async (tx) => {
        await updatePlayerDimension(tx, playerId, toDimension);
        await createPlayerEvent(tx, {
            playerId,
            type: "dimension_change",
            dimension: toDimension,
            metadata: fromDimension != null
                ? { from: fromDimension, to: toDimension }
                : null,
        });
    });
}
/**
 * Flow kematian player:
 * 1. incrementDeath          (PlayerStats.deaths + 1)
 * 2. createPlayerEvent       (death)
 *
 * Jika `killerPlayerId` diberikan (dibunuh player lain):
 * 3. incrementPlayerKill     (PlayerStats.playerKills milik killer + 1)
 * 4. createPlayerEvent       (player_kill untuk killer)
 */
export async function handlePlayerDeath(playerId, cause, dimension, killerPlayerId) {
    return prisma.$transaction(async (tx) => {
        await incrementDeath(tx, playerId);
        await createPlayerEvent(tx, {
            playerId,
            type: "death",
            dimension,
            cause: cause ?? "unknown",
            targetPlayerId: killerPlayerId ?? null,
        });
        if (killerPlayerId && killerPlayerId !== playerId) {
            await incrementPlayerKill(tx, killerPlayerId);
            await createPlayerEvent(tx, {
                playerId: killerPlayerId,
                type: "player_kill",
                dimension,
                targetPlayerId: playerId,
            });
        }
    });
}
/**
 * Flow mob kill:
 * 1. incrementMobKill        (PlayerStats.mobKills + 1)
 * 2. createPlayerEvent       (mob_kill) â€” hanya jika `storeEvent = true`
 *
 * `storeEvent` dikontrol oleh config `STORE_MOB_KILL_EVENTS` (TASK 16).
 * Statistik tetap bertambah walau event detail tidak disimpan.
 */
export async function handlePlayerMobKill(playerId, mobType, dimension, storeEvent = true) {
    return prisma.$transaction(async (tx) => {
        await incrementMobKill(tx, playerId);
        if (storeEvent) {
            await createPlayerEvent(tx, {
                playerId,
                type: "mob_kill",
                dimension,
                mobType,
            });
        }
    });
}
/**
 * Flow XP update:
 * 1. updateXP                 (PlayerStats.level + xpProgress)
 * 2. createPlayerEvent        (xp_update)
 *
 * Event `xp_update` dikirim berkala oleh behavior pack (polling 3 detik).
 * Level/progres disimpan sebagai nilai terkini (bukan increment) karena
 * polling tidak boleh menumpuk nilai lama.
 */
export async function handleXPUpdate(playerId, level, xpProgress) {
    return prisma.$transaction(async (tx) => {
        await updateXP(tx, playerId, level, xpProgress);
        await createPlayerEvent(tx, {
            playerId,
            type: "xp_update",
            metadata: { level: Math.max(0, Math.floor(level || 0)), xpProgress: Math.max(0, Math.floor(xpProgress || 0)) },
        });
    });
}
/**
 * Flow item collect:
 * 1. incrementItem            (PlayerStats.ironIngot/goldIngot/diamond/emerald + N)
 * 2. createPlayerEvent        (item_collect)
 *
 * `itemStatKey` adalah key normalisasi (iron_ingot, gold_ingot, diamond, emerald).
 * Item di luar whitelist diabaikan di statsService (tidak membuat event).
 */
export async function handleItemCollect(playerId, itemStatKey, count, dimension) {
    return prisma.$transaction(async (tx) => {
        const stats = await incrementItem(tx, playerId, itemStatKey, count);
        if (!stats) return; // item di luar whitelist
        await createPlayerEvent(tx, {
            playerId,
            type: "item_collect",
            dimension: dimension ?? null,
            cause: null,
            metadata: { itemStatKey, count: Math.max(0, Math.floor(count || 0)) },
        });
    });
}
//# sourceMappingURL=composite.js.map