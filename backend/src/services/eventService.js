import { AppError } from "../lib/app-error.js";
// ---------------------------------------------------------------------------
// createPlayerEvent — simpan event aktivitas player
// metadata di-serialize ke JSON string (SQLite)
// ---------------------------------------------------------------------------
export async function createPlayerEvent(client, input) {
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
export async function getRecentActivity(client, limit = 20) {
    return client.playerEvent.findMany({
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
            player: { select: { name: true, avatarUuid: true } },
        },
    });
}
// ---------------------------------------------------------------------------
// getPlayerActivity — activity seorang player
// ---------------------------------------------------------------------------
export async function getPlayerActivity(client, playerId, limit = 20) {
    return client.playerEvent.findMany({
        where: { playerId },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
            player: { select: { name: true, avatarUuid: true } },
        },
    });
}
export async function getActivity(client, query, cursor, // ISO timestamp dari item terakhir
limit = 30) {
    const createdAtCond = {};
    if (query.from !== undefined)
        createdAtCond.gte = query.from;
    if (query.to !== undefined)
        createdAtCond.lte = query.to;
    if (cursor !== undefined) {
        const cursorDate = new Date(cursor);
        if (Number.isNaN(cursorDate.getTime())) {
            throw new AppError(400, "INVALID_CURSOR", "Cursor tidak valid");
        }
        createdAtCond.lt = cursorDate;
    }
    const where = {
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
        include: { player: { select: { name: true, id: true, avatarUuid: true } } },
    });
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    const nextCursor = hasMore
        ? (items[items.length - 1]?.createdAt.toISOString() ?? null)
        : null;
    return { items, nextCursor, hasMore };
}
//# sourceMappingURL=eventService.js.map