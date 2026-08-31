import { prisma } from "../lib/prisma.js";
import { logger } from "../utils/logger.js";
import { incrementPlaytime } from "./statsService.js";
/**
 * Tutup semua sesi terbuka dan tandai semua player offline.
 *
 * Dipanggil saat:
 * - Backend startup (TASK 36) — hindari ghost online player
 * - Deteksi Minecraft server offline/restart (TASK 37)
 *
 * Semua dalam SATU transaksi agar konsisten:
 * - Sesi ditutup dengan playtime terhitung (mencegah playtime tak terbatas)
 * - Player yang masih ditandai online di-downgrade ke offline
 */
export async function reconcileOnlineState() {
    const openSessions = await prisma.playerSession.findMany({
        where: { leftAt: null },
        select: { id: true, playerId: true, joinedAt: true },
    });
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
        let sessionsClosed = 0;
        for (const session of openSessions) {
            const playtimeSeconds = Math.max(0, Math.floor((now.getTime() - session.joinedAt.getTime()) / 1000));
            await tx.playerSession.update({
                where: { id: session.id },
                data: { leftAt: now, playtimeSeconds },
            });
            // Akumulasikan playtime sesi yang ditutup paksa ke statistik player.
            await incrementPlaytime(tx, session.playerId, playtimeSeconds);
            sessionsClosed++;
        }
        const players = await tx.player.updateMany({
            where: { online: true },
            data: { online: false, lastSeenAt: now },
        });
        return { sessionsClosed, playersClosed: players.count };
    });
    if (result.sessionsClosed > 0 || result.playersClosed > 0) {
        logger.info("Reconciliation online state", result);
    }
    return result;
}
//# sourceMappingURL=reconcileService.js.map