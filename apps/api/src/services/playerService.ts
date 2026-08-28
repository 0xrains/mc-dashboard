import type { Prisma, PrismaClient } from "@prisma/client";
import type { MinecraftDimension } from "@tomodaki/shared";
import { AppError } from "../lib/app-error.js";

// ---------------------------------------------------------------------------
// Tipe helper — menerima prisma global ATAU transaction client (tx).
// Hanya model delegates yang dipilih agar PrismaClient & TransactionClient
// keduanya bisa diteruskan ke fungsi service.
// ---------------------------------------------------------------------------
export type DbClient = Pick<
  PrismaClient,
  "player" | "playerSession" | "playerEvent" | "playerStats" | "serverSnapshot"
>;

// ---------------------------------------------------------------------------
// findOrCreatePlayer
// ---------------------------------------------------------------------------
export async function findOrCreatePlayer(
  client: DbClient,
  xuid: string | null,
  name: string,
) {
  // Cari berdasarkan XUID (identitas stabil)
  if (xuid) {
    const existing = await client.player.findUnique({ where: { xuid } });
    if (existing) return existing;
  }

  // Belum ada → buat player baru
  return client.player.create({
    data: {
      xuid,
      name,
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
export async function setPlayerOnline(client: DbClient, playerId: string) {
  return client.player.update({
    where: { id: playerId },
    data: { online: true, lastSeenAt: new Date() },
  });
}

// ---------------------------------------------------------------------------
// setPlayerOffline
// ---------------------------------------------------------------------------
export async function setPlayerOffline(client: DbClient, playerId: string) {
  return client.player.update({
    where: { id: playerId },
    data: { online: false, lastSeenAt: new Date() },
  });
}

// ---------------------------------------------------------------------------
// updatePlayerDimension
// ---------------------------------------------------------------------------
export async function updatePlayerDimension(
  client: DbClient,
  playerId: string,
  dimension: MinecraftDimension,
) {
  return client.player.update({
    where: { id: playerId },
    data: { currentDimension: dimension },
  });
}

// ---------------------------------------------------------------------------
// getPlayerById — throw AppError jika tidak ditemukan
// ---------------------------------------------------------------------------
export async function getPlayerById(client: DbClient, playerId: string) {
  const player = await client.player.findUnique({
    where: { id: playerId },
    include: { stats: true },
  });
  if (!player) {
    throw new AppError(404, "PLAYER_NOT_FOUND", "Player tidak ditemukan");
  }
  return player;
}

// ---------------------------------------------------------------------------
// getPlayerByXuid
// ---------------------------------------------------------------------------
export async function getPlayerByXuid(client: DbClient, xuid: string) {
  const player = await client.player.findUnique({
    where: { xuid },
    include: { stats: true },
  });
  if (!player) {
    throw new AppError(404, "PLAYER_NOT_FOUND", "Player tidak ditemukan");
  }
  return player;
}

// ---------------------------------------------------------------------------
// listPlayers — daftar player dengan search, filter, sort, pagination
// ---------------------------------------------------------------------------

export type PlayerSort = "name" | "lastSeenAt" | "firstJoinedAt" | "playtime";

export interface ListPlayersOptions {
  search?: string;
  online?: boolean;
  sort?: PlayerSort;
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export type PlayerWithStats = Prisma.PlayerGetPayload<{
  include: { stats: true };
}>;

export interface ListPlayersResult {
  items: PlayerWithStats[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listPlayers(
  client: DbClient,
  options: ListPlayersOptions = {},
): Promise<ListPlayersResult> {
  const page = options.page ?? 1;
  const pageSize = options.pageSize ?? 20;
  const order = options.order ?? "desc";
  const sort = options.sort ?? "lastSeenAt";

  const where: Prisma.PlayerWhereInput = {
    ...(options.search ? { name: { contains: options.search } } : {}),
    ...(options.online !== undefined ? { online: options.online } : {}),
  };

  const total = await client.player.count({ where });

  const items = await client.player.findMany({
    where,
    orderBy: buildPlayerOrderBy(sort, order),
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: { stats: true },
  });

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

function buildPlayerOrderBy(
  sort: PlayerSort,
  order: "asc" | "desc",
): Prisma.PlayerOrderByWithRelationInput[] {
  switch (sort) {
    case "name":
      return [{ name: order }];
    case "firstJoinedAt":
      return [{ firstJoinedAt: order }];
    case "playtime":
      return [{ stats: { playtimeSeconds: order } }];
    case "lastSeenAt":
    default:
      return [{ lastSeenAt: order }];
  }
}

// ---------------------------------------------------------------------------
// listOnlinePlayers — player yang sedang online
// ---------------------------------------------------------------------------
export async function listOnlinePlayers(client: DbClient, limit = 100) {
  return client.player.findMany({
    where: { online: true },
    orderBy: { name: "asc" },
    take: limit,
    select: {
      id: true,
      name: true,
      currentDimension: true,
      lastSeenAt: true,
    },
  });
}

// ---------------------------------------------------------------------------
// listRecentPlayers — player terakhir aktif
// ---------------------------------------------------------------------------
export async function listRecentPlayers(client: DbClient, limit = 10) {
  return client.player.findMany({
    orderBy: { lastSeenAt: "desc" },
    take: limit,
    include: { stats: true },
  });
}