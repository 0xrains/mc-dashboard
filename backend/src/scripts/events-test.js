import { prisma } from "../lib/prisma.js";
import { processCollectorEvent } from "../services/collectorService.js";
const XUID_A = "events-test-xuid-a";
const NAME_A = "EventsTestA";
const XUID_B = "events-test-xuid-b";
const NAME_B = "EventsTestB";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
async function main() {
    console.log("=== TOMODAKI Events Test (dimension/death/player_kill) ===");
    // Bersihkan data test
    await prisma.player.deleteMany({
        where: { xuid: { in: [XUID_A, XUID_B] } },
    });
    // Join dua player
    await processCollectorEvent({
        type: "join",
        player: { name: NAME_A, xuid: XUID_A },
        timestamp: Date.now(),
    });
    await processCollectorEvent({
        type: "join",
        player: { name: NAME_B, xuid: XUID_B },
        timestamp: Date.now(),
    });
    const a = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_A } });
    const b = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_B } });
    console.log("[setup] Player A:", a.id, "| Player B:", b.id);
    // --- TASK 13: Dimension change ---
    await processCollectorEvent({
        type: "dimension_change",
        player: { name: NAME_A, xuid: XUID_A },
        fromDimension: "overworld",
        toDimension: "nether",
        timestamp: Date.now(),
    });
    const aNether = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_A } });
    assert(aNether.currentDimension === "nether", "A currentDimension = nether");
    console.log("[1] Overworld → Nether terdeteksi ✓ (current:", aNether.currentDimension, ")");
    await processCollectorEvent({
        type: "dimension_change",
        player: { name: NAME_A, xuid: XUID_A },
        fromDimension: "nether",
        toDimension: "overworld",
        timestamp: Date.now(),
    });
    const aOverworld = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_A } });
    assert(aOverworld.currentDimension === "overworld", "A currentDimension = overworld");
    console.log("[2] Nether → Overworld terdeteksi ✓");
    await processCollectorEvent({
        type: "dimension_change",
        player: { name: NAME_A, xuid: XUID_A },
        fromDimension: "overworld",
        toDimension: "the_end",
        timestamp: Date.now(),
    });
    const aEnd = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_A } });
    assert(aEnd.currentDimension === "the_end", "A currentDimension = the_end");
    console.log("[3] The End terdeteksi ✓");
    // Verifikasi event dimension_change punya metadata from/to
    const dimEvent = await prisma.playerEvent.findFirst({
        where: { playerId: a.id, type: "dimension_change" },
        orderBy: { createdAt: "desc" },
    });
    const meta = dimEvent ? JSON.parse(dimEvent.metadata ?? "{}") : null;
    assert(meta?.from === "overworld" && meta?.to === "the_end", "metadata from/to");
    console.log("[4] Metadata dimension from/to tersimpan ✓");
    // --- TASK 14: Death (tanpa killer) ---
    await processCollectorEvent({
        type: "death",
        player: { name: NAME_B, xuid: XUID_B },
        cause: "lava",
        dimension: "overworld",
        timestamp: Date.now(),
    });
    const statsB1 = await prisma.playerStats.findUnique({ where: { playerId: b.id } });
    assert(statsB1?.deaths === 1, "B deaths = 1 (lava)");
    console.log("[5] Death (lava) → deaths:", statsB1?.deaths, "✓");
    // --- TASK 15: Player Kill (A membunuh B) ---
    await processCollectorEvent({
        type: "death",
        player: { name: NAME_B, xuid: XUID_B },
        cause: "player",
        dimension: "nether",
        targetPlayer: { name: NAME_A, xuid: XUID_A },
        timestamp: Date.now(),
    });
    const statsA = await prisma.playerStats.findUnique({ where: { playerId: a.id } });
    const statsB2 = await prisma.playerStats.findUnique({ where: { playerId: b.id } });
    assert(statsA?.playerKills === 1, "A playerKills = 1");
    assert(statsB2?.deaths === 2, "B deaths = 2");
    console.log("[6] A kill B → A.playerKills:", statsA?.playerKills, "| B.deaths:", statsB2?.deaths, "✓");
    // Verifikasi event death + player_kill dibuat, tanpa double
    const deathEvents = await prisma.playerEvent.findMany({
        where: { playerId: b.id, type: "death" },
    });
    const killEvents = await prisma.playerEvent.findMany({
        where: { playerId: a.id, type: "player_kill" },
    });
    assert(deathEvents.length === 2, "event death = 2 (lava + player)");
    assert(killEvents.length === 1, "event player_kill = 1");
    assert(killEvents[0]?.targetPlayerId === b.id, "player_kill target = B");
    console.log("[7] Events death=2, player_kill=1, target=B ✓ (tidak double-count)");
    // Bersihkan
    await prisma.player.deleteMany({
        where: { xuid: { in: [XUID_A, XUID_B] } },
    });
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
//# sourceMappingURL=events-test.js.map