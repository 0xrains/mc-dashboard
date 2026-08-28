import type { DbClient } from "./playerService.js";
import { AppError } from "../lib/app-error.js";
import type { Prisma } from "@prisma/client";
import type { MinecraftDimension, PlayerEventType } from "@tomodaki/shared";

// ---------------------------------------------------------------------------
// Input untuk createPlayerEvent
// ---------------------------------------------------------------------------
export interface CreatePlayerEventInput {
  playerId: string;
  type: PlayerEventType;
  dimension?: MinecraftDimension | null;
  targetPlayerId?: string | null;
  targetName?: string | null;
  mobType?: string | null;
  cause?: string | null;
  metadata?: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// createPlayerEvent — simpan event aktivitas player
// metadata di-serialize ke JSON string (SQLite)
// ---------------------------------------------------------------------------
export async function createPlayerEvent(
  client: DbClient,
  input: CreatePlayerEventInput,
) {
  return client.playerEvent.create({
    data: {
      playerId: input.playerId,
      type: input.type,
      dimension: input.dimension ?? null,
      targetPlayerId: input.targetPlayerId ?? null,
      targetName: input.targetName ?? null,
      mobType: input.mobType ?? null,
      cause: input.cause ?? null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  });
}

// ---------------------------------------------------------------------------
// getRecentActivity — event terbaru (dengan nama player)
// ---------------------------------------------------------------------------
export async function getRecentActivity(client: DbClient, limit = 20) {
  return client.playerEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      player: { select: { name: true } },
    },
  });
}

// ---------------------------------------------------------------------------
// getPlayerActivity — activity seorang player
// ---------------------------------------------------------------------------
export async function getPlayerActivity(
  client: DbClient,
  playerId: string,
  limit = 20,
) {
  return client.playerEvent.findMany({
    where: { playerId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      player: { select: { name: true } },
    },
  });
}

// ---------------------------------------------------------------------------
// getActivity — timeline dengan cursor pagination + filter
// ---------------------------------------------------------------------------
export interface ActivityQuery {
  types?: string[];
  playerId?: string;
  from?: Date;
  to?: Date;
}

export interface ActivityPage {
  items: ActivityEventRow[];
  nextCursor: string | null;
  hasMore: boolean;
}

export type ActivityEventRow = Prisma.PlayerEventGetPayload<{
  include: { player: { select: { name: true; id: true } } };
}>;

export async function getActivity(
  client: DbClient,
  query: ActivityQuery,
  cursor?: string, // ISO timestamp dari item terakhir
  limit = 30,
): Promise<ActivityPage> {
  const createdAtCond: Prisma.DateTimeFilter = {};
  if (query.from !== undefined) createdAtCond.gte = query.from;
  if (query.to !== undefined) createdAtCond.lte = query.to;
  if (cursor !== undefined) {
    const cursorDate = new Date(cursor);
    if (Number.isNaN(cursorDate.getTime())) {
      throw new AppError(400, "INVALID_CURSOR", "Cursor tidak valid");
    }
    createdAtCond.lt = cursorDate;
  }

  const where: Prisma.PlayerEventWhereInput = {
    ...(query.types && query.types.length > 0
      ? { type: { in: query.types } }
      : {}),
    ...(query.playerId ? { playerId: query.playerId } : {}),
    ...(Object.keys(createdAtCond).length > 0
      ? { createdAt: createdAtCond }
      : {}),
  };

  const rows = await client.playerEvent.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    include: { player: { select: { name: true, id: true } } },
  });

  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  const nextCursor = hasMore
    ? (items[items.length - 1]?.createdAt.toISOString() ?? null)
    : null;

  return { items, nextCursor, hasMore };
}