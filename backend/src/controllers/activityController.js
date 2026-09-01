import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { prisma } from "../lib/prisma.js";
import { getActivity } from "../services/eventService.js";
import { toActivityEvent } from "../utils/serializers.js";
const ACTIVITY_TYPES = [
    "join",
    "leave",
    "spawn",
    "respawn",
    "death",
    "player_kill",
    "mob_kill",
    "dimension_change",
    "xp_update",
    "item_collect",
];
const ACTIVITY_TYPES_SET = new Set(ACTIVITY_TYPES);
const activityQuerySchema = z.object({
    type: z.string().max(128).optional(),
    player: z.string().max(64).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    cursor: z.string().max(64).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
});
// GET /api/activity â€” timeline activity (cursor pagination, filter)
export async function getActivityHandler(req, res, next) {
    const parsed = activityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        next(new AppError(400, "VALIDATION_ERROR", "Query tidak valid"));
        return;
    }
    try {
        // Parse type (bisa comma-separated, mis. "join,leave")
        let types;
        if (parsed.data.type) {
            types = parsed.data.type
                .split(",")
                .map((t) => t.trim())
                .filter((t) => t.length > 0);
            if (types.some((t) => !ACTIVITY_TYPES_SET.has(t))) {
                next(new AppError(400, "VALIDATION_ERROR", "Tipe aktivitas tidak valid"));
                return;
            }
        }
        // Resolve filter player (nama) â†’ playerId
        let playerId;
        if (parsed.data.player) {
            const player = await prisma.player.findFirst({
                where: { name: parsed.data.player },
                select: { id: true },
            });
            if (!player) {
                res.json({ items: [], nextCursor: null, hasMore: false });
                return;
            }
            playerId = player.id;
        }
        const page = await getActivity(prisma, {
            types,
            playerId,
            from: parsed.data.from ? new Date(parsed.data.from) : undefined,
            to: parsed.data.to ? new Date(parsed.data.to) : undefined,
        }, parsed.data.cursor, parsed.data.limit);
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
//# sourceMappingURL=activityController.js.map
