import { prisma } from "../lib/prisma.js";
import { processCollectorEvent } from "../services/collectorService.js";
const TEST_XUID = "collector-test-xuid-0001";
const TEST_NAME = "CollectorTest";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function main() {
    console.log("=== TOMODAKI Collector Test (join/spawn/respawn/leave) ===");
    // Bersihkan data test sebelumnya
    await prisma.player.deleteMany({ where: { xuid: TEST_XUID } });
    // 1) Join → player dibuat, online, session terbuka, joins=1
    await processCollectorEvent({
        type: "join",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        timestamp: Date.now(),
    });
    let player = await prisma.player.findUnique({
        where: { xuid: TEST_XUID },
        include: { stats: true, sessions: true, events: true },
    });
    assert(player !== null, "player dibuat");
    assert(player.online === true, "online true");
    assert(player.stats?.joins === 1, "joins = 1");
    assert(player.sessions.length === 1, "session dibuat");
    assert(player.sessions[0].leftAt === null, "session masih terbuka");
    console.log("[1] Join → player dibuat, online, session terbuka, joins=1 ✓");
    // 2) Spawn (initial) → event spawn, dimension overworld
    await processCollectorEvent({
        type: "spawn",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        dimension: "overworld",
        initialSpawn: true,
        timestamp: Date.now(),
    });
    // 3) Respawn → event respawn (bukan spawn)
    await processCollectorEvent({
        type: "respawn",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        dimension: "overworld",
        initialSpawn: false,
        timestamp: Date.now(),
    });
    const playerAfterSpawn = await prisma.player.findUnique({
        where: { xuid: TEST_XUID },
        include: { events: true },
    });
    const types = playerAfterSpawn.events.map((e) => e.type);
    assert(types.includes("spawn"), "event spawn ada");
    assert(types.includes("respawn"), "event respawn ada");
    assert(types.filter((t) => t === "spawn").length === 1, "spawn hanya 1x");
    assert(types.filter((t) => t === "respawn").length === 1, "respawn hanya 1x");
    console.log("[2-3] Spawn & respawn terdeteksi & tidak tertukar ✓");
    // 4) Leave → offline, session ditutup, playtime terakumulasi ke PlayerStats
    // Jeda sebentar agar playtime sesi > 0 (fix akumulasi bug: playtime 0 terus).
    await sleep(1200);
    await processCollectorEvent({
        type: "leave",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        timestamp: Date.now(),
    });
    player = await prisma.player.findUnique({
        where: { xuid: TEST_XUID },
        include: { stats: true, sessions: true, events: true },
    });
    assert(player.online === false, "offline setelah leave");
    assert(player.sessions[0].leftAt !== null, "session ditutup");
    assert((player.sessions[0].playtimeSeconds ?? 0) > 0, "playtime sesi terhitung");
    // Akumulasi ke PlayerStats.playtimeSeconds harus == playtime sesi (bug 3).
    assert(player.stats?.playtimeSeconds === player.sessions[0].playtimeSeconds, "playtime terakumulasi ke PlayerStats");
    assert((player.stats?.playtimeSeconds ?? 0) > 0, "PlayerStats.playtimeSeconds > 0");
    assert(player.events.map((e) => e.type).includes("leave"), "event leave ada");
    console.log("[4] Leave → offline, session ditutup, playtime akumulasi ✓");
    // Bersihkan data test
    await prisma.player.deleteMany({ where: { xuid: TEST_XUID } });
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
//# sourceMappingURL=collector-test.js.map