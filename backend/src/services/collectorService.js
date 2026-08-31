import { prisma } from "../lib/prisma.js";
import { broadcaster } from "../socket/broadcaster.js";
import { handlePlayerDeath, handlePlayerDimensionChange, handlePlayerJoin, handlePlayerLeave, handlePlayerMobKill, handlePlayerSpawn, } from "./composite.js";
import { findOrCreatePlayer, listOnlinePlayers } from "./playerService.js";
import { toPublicOnlinePlayer } from "../utils/serializers.js";
// ---------------------------------------------------------------------------
// Collector Service — memproses event dari Minecraft Behavior Pack
// dan menerjemahkannya ke operasi database (melalui composite handlers).
// ---------------------------------------------------------------------------
const DIMENSION_MAP = {
    "minecraft:overworld": "overworld",
    "minecraft:nether": "nether",
    "minecraft:the_end": "the_end",
    overworld: "overworld",
    nether: "nether",
    the_end: "the_end",
};
function normalizeDimension(dimension) {
    if (!dimension)
        return "unknown";
    const key = dimension.toLowerCase();
    return DIMENSION_MAP[key] ?? "unknown";
}
async function resolvePlayer(player) {
    return findOrCreatePlayer(prisma, player.xuid, player.name);
}
/**
 * Broadcast daftar player online terbaru (event `players:update`) sehingga
 * widget Online Players di frontend selalu sinkron tanpa menunggu refetch.
 */
async function broadcastOnlinePlayers() {
    const players = await listOnlinePlayers(prisma, 100);
    broadcaster.playersUpdate(players.map(toPublicOnlinePlayer));
}
/**
 * Proses satu event collector → update database + broadcast realtime.
 * (death/kill/dimension ditangani di TASK 13-16.)
 */
export async function processCollectorEvent(event) {
    switch (event.type) {
        case "join": {
            const result = await handlePlayerJoin(event.player.xuid, event.player.name);
            broadcaster.playerJoin({
                id: result.player.id,
                name: result.player.name,
                xuid: event.player.xuid,
                dimension: "unknown",
                joinedAt: new Date().toISOString(),
            });
            await broadcastOnlinePlayers();
            break;
        }
        case "leave": {
            const player = await resolvePlayer(event.player);
            await handlePlayerLeave(player.id);
            broadcaster.playerLeave({ id: player.id, name: player.name });
            await broadcastOnlinePlayers();
            break;
        }
        case "spawn":
        case "respawn": {
            const player = await resolvePlayer(event.player);
            const dimension = normalizeDimension(event.dimension);
            await handlePlayerSpawn(player.id, dimension, event.type === "respawn");
            broadcaster.playerEvent({
                id: "",
                playerId: player.id,
                type: event.type,
                dimension,
                targetPlayerId: null,
                targetName: null,
                mobType: null,
                cause: null,
                metadata: null,
                createdAt: new Date().toISOString(),
            });
            break;
        }
        case "dimension_change": {
            const player = await resolvePlayer(event.player);
            const toDimension = normalizeDimension(event.toDimension ?? event.dimension);
            const fromDimension = normalizeDimension(event.fromDimension);
            await handlePlayerDimensionChange(player.id, toDimension, fromDimension);
            broadcaster.playerDimension({
                id: player.id,
                name: player.name,
                dimension: toDimension,
            });
            await broadcastOnlinePlayers();
            break;
        }
        case "death": {
            const victim = await resolvePlayer(event.player);
            const dimension = normalizeDimension(event.dimension);
            let killerId;
            if (event.targetPlayer) {
                const killer = await resolvePlayer(event.targetPlayer);
                killerId = killer.id;
            }
            // handlePlayerDeath mengelola death (+ player_kill) dalam satu transaksi:
            // - deaths victim + 1
            // - playerKills killer + 1 (jika dibunuh player)
            // - event "death" + event "player_kill"
            await handlePlayerDeath(victim.id, event.cause ?? "unknown", dimension, killerId);
            break;
        }
        case "player_kill":
            // player_kill sudah ditangani lewat event "death" (targetPlayer).
            break;
        case "mob_kill": {
            const player = await resolvePlayer(event.player);
            const dimension = normalizeDimension(event.dimension);
            // Config STORE_MOB_KILL_EVENTS — jika false, statistik tetap bertambah
            // tetapi event detail tidak disimpan (server ramai).
            const storeEvent = process.env.STORE_MOB_KILL_EVENTS !== "false";
            await handlePlayerMobKill(player.id, event.mobType ?? "unknown", dimension, storeEvent);
            break;
        }
        default:
            break;
    }
}
//# sourceMappingURL=collectorService.js.map