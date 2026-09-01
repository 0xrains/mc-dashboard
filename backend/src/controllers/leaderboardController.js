import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { prisma } from "../lib/prisma.js";
import { getLeaderboard } from "../services/statsService.js";
// Whitelist metrik — TIDAK menerima kolom arbitrary
const SORT_WHITELIST = [
    "playtime",
    "deaths",
    "playerKills",
    "mobKills",
    "joins",
    "level",
    "ironIngot",
    "goldIngot",
    "diamond",
    "emerald",
];
const leaderboardQuerySchema = z.object({
    sort: z.enum(SORT_WHITELIST).default("playtime"),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});
// GET /api/leaderboards?sort=&limit=
export async function getLeaderboardHandler(req, res, next) {
    const parsed = leaderboardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        next(new AppError(400, "VALIDATION_ERROR", "Query tidak valid"));
        return;
    }
    try {
        const entries = await getLeaderboard(prisma, parsed.data.sort, parsed.data.limit);
        res.json(entries);
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=leaderboardController.js.map