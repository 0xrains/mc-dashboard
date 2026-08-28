import type { LeaderboardMetric } from "@tomodaki/shared";
import type { Prisma } from "@prisma/client";
import type { DbClient } from "./playerService.js";

// ---------------------------------------------------------------------------
// Mapping LeaderboardMetric → field di tabel PlayerStats
// ---------------------------------------------------------------------------
const LEADERBOARD_FIELD = {
  playtime: "playtimeSeconds",
  deaths: "deaths",
  playerKills: "playerKills",
  mobKills: "mobKills",
  joins: "joins",
} as const satisfies Record<LeaderboardMetric, string>;

// ---------------------------------------------------------------------------
// incrementDeath
// ---------------------------------------------------------------------------
export async function incrementDeath(client: DbClient, playerId: string) {
  return client.playerStats.upsert({
    where: { playerId },
    create: { playerId, deaths: 1 },
    update: { deaths: { increment: 1 } },
  });
}

// ---------------------------------------------------------------------------
// incrementPlayerKill
// ---------------------------------------------------------------------------
export async function incrementPlayerKill(client: DbClient, playerId: string) {
  return client.playerStats.upsert({
    where: { playerId },
    create: { playerId, playerKills: 1 },
    update: { playerKills: { increment: 1 } },
  });
}

// ---------------------------------------------------------------------------
// incrementMobKill
// ---------------------------------------------------------------------------
export async function incrementMobKill(client: DbClient, playerId: string) {
  return client.playerStats.upsert({
    where: { playerId },
    create: { playerId, mobKills: 1 },
    update: { mobKills: { increment: 1 } },
  });
}

// ---------------------------------------------------------------------------
// incrementJoin
// ---------------------------------------------------------------------------
export async function incrementJoin(client: DbClient, playerId: string) {
  return client.playerStats.upsert({
    where: { playerId },
    create: { playerId, joins: 1 },
    update: { joins: { increment: 1 } },
  });
}

// ---------------------------------------------------------------------------
// getPlayerStats — ambil statistik player
// ---------------------------------------------------------------------------
export async function getPlayerStats(client: DbClient, playerId: string) {
  return client.playerStats.findUnique({ where: { playerId } });
}

// ---------------------------------------------------------------------------
// getLeaderboard — ranking berdasarkan metrik tertentu
// ---------------------------------------------------------------------------
export async function getLeaderboard(
  client: DbClient,
  sortBy: LeaderboardMetric,
  limit = 10,
) {
  const field = LEADERBOARD_FIELD[sortBy];

  const stats = await client.playerStats.findMany({
    orderBy: { [field]: "desc" } as Prisma.PlayerStatsOrderByWithRelationInput,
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