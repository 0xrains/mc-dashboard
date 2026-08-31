// ---------------------------------------------------------------------------
// Mapping LeaderboardMetric → field di tabel PlayerStats
// ---------------------------------------------------------------------------
const LEADERBOARD_FIELD = {
    playtime: "playtimeSeconds",
    deaths: "deaths",
    playerKills: "playerKills",
    mobKills: "mobKills",
    joins: "joins",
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
            player: { select: { id: true, name: true } },
        },
    });
    return stats.map((s, index) => ({
        playerId: s.player.id,
        name: s.player.name,
        rank: index + 1,
        metric: sortBy,
        value: Number(s[field]),
    }));
}
//# sourceMappingURL=statsService.js.map