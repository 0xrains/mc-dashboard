// ---------------------------------------------------------------------------
// Mapping LeaderboardMetric → field di tabel PlayerStats
// ---------------------------------------------------------------------------
const LEADERBOARD_FIELD = {
    playtime: "playtimeSeconds",
    deaths: "deaths",
    playerKills: "playerKills",
    mobKills: "mobKills",
    joins: "joins",
    level: "level",
    ironIngot: "ironIngot",
    goldIngot: "goldIngot",
    diamond: "diamond",
    emerald: "emerald",
};
// ---------------------------------------------------------------------------
// incrementDeath
// ---------------------------------------------------------------------------
export async function incrementDeath(client, playerId) {
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, deaths: 1 },
        update: { deaths: { increment: 1 } },
    });
}
// ---------------------------------------------------------------------------
// incrementPlayerKill
// ---------------------------------------------------------------------------
export async function incrementPlayerKill(client, playerId) {
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, playerKills: 1 },
        update: { playerKills: { increment: 1 } },
    });
}
// ---------------------------------------------------------------------------
// incrementMobKill
// ---------------------------------------------------------------------------
export async function incrementMobKill(client, playerId) {
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, mobKills: 1 },
        update: { mobKills: { increment: 1 } },
    });
}
// ---------------------------------------------------------------------------
// incrementJoin
// ---------------------------------------------------------------------------
export async function incrementJoin(client, playerId) {
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, joins: 1 },
        update: { joins: { increment: 1 } },
    });
}
// ---------------------------------------------------------------------------
// incrementPlaytime — tambahkan playtime (detik) ke statistik kumulatif player
// Dipanggil saat sesi ditutup (leave) dan saat reconcile menutup sesi terbuka.
// ---------------------------------------------------------------------------
export async function incrementPlaytime(client, playerId, seconds) {
    const delta = Math.max(0, Math.floor(seconds || 0));
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, playtimeSeconds: delta },
        update: { playtimeSeconds: { increment: delta } },
    });
}
// ---------------------------------------------------------------------------
// updateXP — perbarui level & progres XP player (event `xp_update`)
// ---------------------------------------------------------------------------
export async function updateXP(client, playerId, level, xpProgress) {
    const safeLevel = Math.max(0, Math.floor(level || 0));
    const safeProgress = Math.min(100, Math.max(0, Math.floor(xpProgress || 0)));
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, level: safeLevel, xpProgress: safeProgress },
        update: { level: safeLevel, xpProgress: safeProgress },
    });
}
// ---------------------------------------------------------------------------
// ITEM_FIELD_MAP — konversi key item dari collector → field di PlayerStats
// ---------------------------------------------------------------------------
const ITEM_FIELD_MAP = {
    iron_ingot: "ironIngot",
    gold_ingot: "goldIngot",
    diamond: "diamond",
    emerald: "emerald",
};
// ---------------------------------------------------------------------------
// incrementItem — tambahkan item yang pernah didapat (event `item_collect`)
// `itemStatKey` adalah key normalisasi dari behavior pack (iron_ingot, dll.).
// ---------------------------------------------------------------------------
export async function incrementItem(client, playerId, itemStatKey, count) {
    const field = ITEM_FIELD_MAP[itemStatKey];
    if (!field) {
        // Item di luar whitelist — abaikan (tidak merusak integritas data)
        return null;
    }
    const delta = Math.max(0, Math.floor(count || 0));
    if (delta <= 0) return null;
    return client.playerStats.upsert({
        where: { playerId },
        create: { playerId, [field]: delta },
        update: { [field]: { increment: delta } },
    });
}
// ---------------------------------------------------------------------------
// getPlayerStats — ambil statistik player
// ---------------------------------------------------------------------------
export async function getPlayerStats(client, playerId) {
    return client.playerStats.findUnique({ where: { playerId } });
}
// ---------------------------------------------------------------------------
// getLeaderboard — ranking berdasarkan metrik tertentu
// ---------------------------------------------------------------------------
export async function getLeaderboard(client, sortBy, limit = 10) {
    const field = LEADERBOARD_FIELD[sortBy];
    const stats = await client.playerStats.findMany({
        orderBy: { [field]: "desc" },
        take: limit,
        include: {
            player: { select: { id: true, name: true, avatarUuid: true } },
        },
    });
    const playerIds = stats.map((s) => s.player.id);
    // Ambil sesi aktif untuk playtime live
    const activeSessions = new Map();
    if (sortBy === "playtime" && playerIds.length > 0) {
        const sessions = await client.playerSession.findMany({
            where: { playerId: { in: playerIds }, leftAt: null },
            select: { playerId: true, joinedAt: true },
        });
        for (const s of sessions) {
            activeSessions.set(s.playerId, s.joinedAt.toISOString());
        }
    }
    return stats.map((s, index) => ({
        playerId: s.player.id,
        name: s.player.name,
        avatarUuid: s.player.avatarUuid ?? null,
        rank: index + 1,
        metric: sortBy,
        value: Number(s[field]),
        sessionStartedAt: activeSessions.get(s.player.id) ?? null,
    }));
}
//# sourceMappingURL=statsService.js.map