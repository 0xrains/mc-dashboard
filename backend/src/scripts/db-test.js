import { loadEnv } from "../lib/loadEnv.js";
import { prisma } from "../lib/prisma.js";
loadEnv();
const TEST_XUID = "test-xuid-00000001";
const TEST_NAME = "TestPlayer";
/**
 * Script uji CRUD sederhana untuk memverifikasi bahwa Prisma + SQLite
 * bekerja dengan benar (lihat TASK 3 Acceptance Criteria).
 *
 * Menjalankan: `npm run db:test` (dari root).
 */
async function main() {
    console.log("=== TOMODAKI DB Test — Prisma + SQLite CRUD ===");
    // 1) Find or create player (XUID sebagai identitas stabil, jika tersedia)
    let player = await prisma.player.findUnique({ where: { xuid: TEST_XUID } });
    if (player === null) {
        player = await prisma.player.create({
            data: {
                xuid: TEST_XUID,
                name: TEST_NAME,
                online: true,
                currentDimension: "overworld",
                firstJoinedAt: new Date(),
            },
        });
        console.log("[1] Player dibuat:", player.id, "-", player.name);
    }
    else {
        console.log("[1] Player sudah ada:", player.id, "-", player.name);
    }
    // 2) Upsert PlayerStats (relasi 1:1)
    const stats = await prisma.playerStats.upsert({
        where: { playerId: player.id },
        update: {},
        create: { playerId: player.id, joins: 1 },
    });
    console.log("[2] Stats:", JSON.stringify(stats));
    // 3) Create PlayerSession (join)
    const session = await prisma.playerSession.create({
        data: { playerId: player.id, joinedAt: new Date() },
    });
    console.log("[3] Session dibuat:", session.id);
    // 4) Create PlayerEvent (join)
    const event = await prisma.playerEvent.create({
        data: {
            playerId: player.id,
            type: "join",
            dimension: "overworld",
            metadata: JSON.stringify({ source: "db-test" }),
        },
    });
    console.log("[4] Event dibuat:", event.id, "-", event.type);
    // 5) Close session (leave) + hitung playtime
    const closed = await prisma.playerSession.update({
        where: { id: session.id },
        data: { leftAt: new Date(), playtimeSeconds: 42 },
    });
    console.log("[5] Session ditutup, playtime:", closed.playtimeSeconds, "detik");
    // 6) Read kembali lengkap dengan relasi
    const loaded = await prisma.player.findUnique({
        where: { id: player.id },
        include: { stats: true, sessions: true, events: true },
    });
    console.log("[6] READ player (dengan relasi):", JSON.stringify(loaded, (_key, value) => (typeof value === "bigint" ? value.toString() : value), 2));
    // 7) Update: tandai player offline
    const updated = await prisma.player.update({
        where: { id: player.id },
        data: { online: false, lastSeenAt: new Date() },
    });
    console.log("[7] Player di-update → online =", updated.online);
    // 8) Cleanup data test (biar database tetap bersih)
    await prisma.player.delete({ where: { id: player.id } });
    console.log("[8] Cleanup selesai (data test dihapus).");
    console.log("=== TEST PASSED ===");
}
main()
    .catch((error) => {
    console.error("=== TEST FAILED ===");
    console.error(error);
    process.exitCode = 1;
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=db-test.js.map