import { AppError } from "../lib/app-error.js";
import { getNextAvatarUuid, OWNER_AVATAR_UUID } from "./avatarService.js";
// ---------------------------------------------------------------------------
// findOrCreatePlayer
// ---------------------------------------------------------------------------
export async function findOrCreatePlayer(client, xuid, name, role) {
    // Cari berdasarkan XUID (identitas stabil)
    if (xuid) {
        const existing = await client.player.findUnique({ where: { xuid } });
        if (existing) {
            // Update role jika diberikan dan berbeda
            const nextRole = role ?? existing.role;
            const patch = {};
            if (role && role !== existing.role) {
                patch.role = role;
            }
            // Lazy backfill avatar untuk player lama (avatarUuid null),
            // dan pastikan Owner memakai avatar khusus.
            if (!existing.avatarUuid || (nextRole === "Owner" && existing.avatarUuid !== OWNER_AVATAR_UUID)) {
                patch.avatarUuid = nextRole === "Owner"
                    ? OWNER_AVATAR_UUID
                    : await getNextAvatarUuid(client);
            }
            if (Object.keys(patch).length === 0) {
                return existing;
            }
            return client.player.update({
                where: { id: existing.id },
                data: patch,
            });
        }
    }
    // Belum ada → buat player baru
    return client.player.create({
        data: {
            xuid,
            name,
            role: role ?? "Member",
            avatarUuid: role === "Owner"
                ? OWNER_AVATAR_UUID
                : await getNextAvatarUuid(client),
            online: true,
            firstJoinedAt: new Date(),
            lastSeenAt: new Date(),
            currentDimension: "unknown",
        },
    });
}
// ---------------------------------------------------------------------------
// setPlayerOnline
// ---------------------------------------------------------------------------
export async function setPlayerOnline(client, playerId) {
    return client.player.update({
        where: { id: playerId },
        data: { online: true, lastSeenAt: new Date() },
    });
}
// ---------------------------------------------------------------------------
// setPlayerOffline
// ---------------------------------------------------------------------------
export async function setPlayerOffline(client, playerId) {
    return client.player.update({
        where: { id: playerId },
        data: { online: false, lastSeenAt: new Date() },
    });
}
// ---------------------------------------------------------------------------
// updatePlayerDimension
// ---------------------------------------------------------------------------
export async function updatePlayerDimension(client, playerId, dimension) {
    return client.player.update({
        where: { id: playerId },
        data: { currentDimension: dimension },
    });
}
// ---------------------------------------------------------------------------
// getPlayerById — throw AppError jika tidak ditemukan
// ---------------------------------------------------------------------------
export async function getPlayerById(client, playerId) {
    const player = await client.player.findUnique({
        where: { id: playerId },
        include: {
            stats: true,
            sessions: { where: { leftAt: null }, orderBy: { joinedAt: "desc" }, take: 1 },
        },
    });
    if (!player) {
        throw new AppError(404, "PLAYER_NOT_FOUND", "Player tidak ditemukan");
    }
    return player;
}
// ---------------------------------------------------------------------------
// getPlayerByXuid
// ---------------------------------------------------------------------------
export async function getPlayerByXuid(client, xuid) {
    const player = await client.player.findUnique({
        where: { xuid },
        include: {
            stats: true,
            sessions: { where: { leftAt: null }, orderBy: { joinedAt: "desc" }, take: 1 },
        },
    });
    if (!player) {
        throw new AppError(404, "PLAYER_NOT_FOUND", "Player tidak ditemukan");
    }
    return player;
}
export async function listPlayers(client, options = {}) {
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    const order = options.order ?? "desc";
    const sort = options.sort ?? "lastSeenAt";
    const where = {
        ...(options.search ? { name: { contains: options.search } } : {}),
        ...(options.online !== undefined ? { online: options.online } : {}),
    };
    const total = await client.player.count({ where });
    const items = await client.player.findMany({
        where,
        orderBy: buildPlayerOrderBy(sort, order),
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
            stats: true,
            sessions: { where: { leftAt: null }, orderBy: { joinedAt: "desc" }, take: 1 },
        },
    });
    return {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
    };
}
function buildPlayerOrderBy(sort, order) {
    switch (sort) {
        case "name":
            return [{ name: order }];
        case "firstJoinedAt":
            return [{ firstJoinedAt: order }];
        case "playtime":
            return [{ stats: { playtimeSeconds: order } }];
        case "level":
            return [{ stats: { level: order } }];
        case "lastSeenAt":
        default:
            return [{ lastSeenAt: order }];
    }
}
// ---------------------------------------------------------------------------
// listOnlinePlayers — player yang sedang online
// ---------------------------------------------------------------------------
export async function listOnlinePlayers(client, limit = 100) {
    const players = await client.player.findMany({
        where: { online: true },
        orderBy: { name: "asc" },
        take: limit,
        select: {
            id: true,
            name: true,
            role: true,
            avatarUuid: true,
            currentDimension: true,
            lastSeenAt: true,
            stats: { select: { playtimeSeconds: true } },
        },
    });
    // Ambil sesi aktif untuk playtime live
    const ids = players.map((p) => p.id);
    const activeSessions = new Map();
    if (ids.length > 0) {
        const sessions = await client.playerSession.findMany({
            where: { playerId: { in: ids }, leftAt: null },
            select: { playerId: true, joinedAt: true },
        });
        for (const s of sessions) {
            activeSessions.set(s.playerId, s.joinedAt);
        }
    }
    return players.map((p) => ({
        ...p,
        sessionStartedAt: activeSessions.get(p.id)?.toISOString() ?? null,
    }));
}
// ---------------------------------------------------------------------------
// listRecentPlayers — player terakhir aktif
// ---------------------------------------------------------------------------
export async function listRecentPlayers(client, limit = 10) {
    return client.player.findMany({
        orderBy: { lastSeenAt: "desc" },
        take: limit,
        include: {
            stats: true,
            sessions: { where: { leftAt: null }, orderBy: { joinedAt: "desc" }, take: 1 },
        },
    });
}
//# sourceMappingURL=playerService.js.map