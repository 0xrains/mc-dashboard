import { AppError } from "../lib/app-error.js";
// ---------------------------------------------------------------------------
// startPlayerSession — buat sesi join baru
// ---------------------------------------------------------------------------
export async function startPlayerSession(client, playerId) {
    return client.playerSession.create({
        data: {
            playerId,
            joinedAt: new Date(),
        },
    });
}
// ---------------------------------------------------------------------------
// getTodayStats — statistik sesi hari ini (unique players + playtime)
// ---------------------------------------------------------------------------
export async function getTodayStats(client) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sessions = await client.playerSession.findMany({
        where: { joinedAt: { gte: startOfToday } },
        select: { playerId: true, playtimeSeconds: true },
    });
    const uniquePlayers = new Set(sessions.map((s) => s.playerId)).size;
    const playtimeSeconds = sessions.reduce((sum, s) => sum + (s.playtimeSeconds ?? 0), 0);
    return { uniquePlayers, playtimeSeconds };
}
// ---------------------------------------------------------------------------
// finishPlayerSession — tutup sesi terakhir yang masih aktif
// Mencari sesi tanpa `leftAt` (latest), lalu menghitung playtime.
// ---------------------------------------------------------------------------
export async function finishPlayerSession(client, playerId) {
    const session = await client.playerSession.findFirst({
        where: { playerId, leftAt: null },
        orderBy: { joinedAt: "desc" },
    });
    if (!session) {
        throw new AppError(404, "NO_ACTIVE_SESSION", "Tidak ada sesi aktif untuk player ini");
    }
    const now = new Date();
    const playtimeSeconds = Math.floor((now.getTime() - session.joinedAt.getTime()) / 1000);
    return client.playerSession.update({
        where: { id: session.id },
        data: { leftAt: now, playtimeSeconds },
    });
}
//# sourceMappingURL=sessionService.js.map