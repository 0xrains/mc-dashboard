import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { prisma } from "../lib/prisma.js";
import { getActivity, } from "../services/eventService.js";
import { getPlayerById, listOnlinePlayers, listPlayers, listRecentPlayers, } from "../services/playerService.js";
import { getPlayerStats } from "../services/statsService.js";
import { toActivityEvent, toPublicOnlinePlayer, toPublicPlayerProfile, toPublicStats, } from "../utils/serializers.js";
const listPlayersQuerySchema = z.object({
    search: z.string().max(64).optional(),
    online: z.enum(["true", "false"]).optional(),
    sort: z.enum(["name", "lastSeenAt", "firstJoinedAt", "playtime", "level"]).optional(),
    order: z.enum(["asc", "desc"]).optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
// GET /api/players — daftar player (search + pagination)
export async function listPlayersHandler(req, res, next) {
    const parsed = listPlayersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        next(new AppError(400, "VALIDATION_ERROR", "Query tidak valid"));
        return;
    }
    try {
        const result = await listPlayers(prisma, {
            search: parsed.data.search,
            online: parsed.data.online === undefined
                ? undefined
                : parsed.data.online === "true",
            sort: parsed.data.sort,
            order: parsed.data.order,
            page: parsed.data.page,
            pageSize: parsed.data.pageSize,
        });
        res.json({
            items: result.items.map(toPublicPlayerProfile),
            total: result.total,
            page: result.page,
            pageSize: result.pageSize,
            totalPages: result.totalPages,
        });
    }
    catch (error) {
        next(error);
    }
}
// GET /api/players/online
export async function listOnlinePlayersHandler(_req, res, next) {
    try {
        const players = await listOnlinePlayers(prisma, 100);
        res.json(players.map(toPublicOnlinePlayer));
    }
    catch (error) {
        next(error);
    }
}
// GET /api/players/recent
export async function listRecentPlayersHandler(_req, res, next) {
    try {
        const players = await listRecentPlayers(prisma, 10);
        res.json(players.map(toPublicPlayerProfile));
    }
    catch (error) {
        next(error);
    }
}
// GET /api/players/:id
export async function getPlayerHandler(req, res, next) {
    const id = req.params.id;
    if (!id) {
        next(new AppError(400, "INVALID_ID", "ID player tidak valid"));
        return;
    }
    try {
        const player = await getPlayerById(prisma, id);
        res.json(toPublicPlayerProfile(player));
    }
    catch (error) {
        next(error);
    }
}
// GET /api/players/:id/stats
export async function getPlayerStatsHandler(req, res, next) {
    const id = req.params.id;
    if (!id) {
        next(new AppError(400, "INVALID_ID", "ID player tidak valid"));
        return;
    }
    try {
        await getPlayerById(prisma, id); // pastikan player ada
        const stats = await getPlayerStats(prisma, id);
        if (!stats) {
            res.json(null);
            return;
        }
        res.json(toPublicStats(stats));
    }
    catch (error) {
        next(error);
    }
}
// GET /api/players/:id/activity?limit=10&cursor=ISO
export async function getPlayerActivityHandler(req, res, next) {
    const id = req.params.id;
    if (!id) {
        next(new AppError(400, "INVALID_ID", "ID player tidak valid"));
        return;
    }
    try {
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
        const cursor = req.query.cursor ? String(req.query.cursor) : undefined;
        const player = await getPlayerById(prisma, id);
        const page = await getActivity(prisma, { playerId: player.id }, cursor, limit);
        res.json({
            items: page.items.map(toActivityEvent),
            nextCursor: page.nextCursor,
            hasMore: page.hasMore,
        });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=playerController.js.map