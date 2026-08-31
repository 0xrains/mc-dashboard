import { prisma } from "../lib/prisma.js";
import { findOrCreatePlayer, setPlayerOffline, setPlayerOnline, updatePlayerDimension, } from "./playerService.js";
import { startPlayerSession, finishPlayerSession } from "./sessionService.js";
import { createPlayerEvent } from "./eventService.js";
import { incrementDeath, incrementJoin, incrementMobKill, incrementPlaytime, incrementPlayerKill, } from "./statsService.js";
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
export async function handlePlayerJoin(xuid, name) {
    return prisma.$transaction(async (tx) => {
        const player = await findOrCreatePlayer(tx, xuid, name);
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
 * 2. updatePlayerDimension   (Player → unknown)
 * 3. finishPlayerSession     (PlayerSession — hitung playtime)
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
 * 2. createPlayerEvent       (dimension_change, metadata from→to)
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
 * 2. createPlayerEvent       (mob_kill) — hanya jika `storeEvent = true`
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
//# sourceMappingURL=composite.js.map