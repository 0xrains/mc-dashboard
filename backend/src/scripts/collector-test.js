import { prisma } from "../lib/prisma.js";
import { processCollectorEvent } from "../services/collectorService.js";
import { getPlayerById, listOnlinePlayers } from "../services/playerService.js";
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
    // 1b) Playtime live — sesi aktif di-expose lewat listOnlinePlayers & getPlayerById
    const onlineList = await listOnlinePlayers(prisma, 10);
    const onlineMe = onlineList.find((p) => p.name === TEST_NAME);
    assert(onlineMe?.sessionStartedAt != null, "listOnlinePlayers.sessionStartedAt");
    const prof = await getPlayerById(prisma, player.id);
    assert(prof.sessions?.[0]?.leftAt === null, "getPlayerById sesi aktif");
    console.log("[1b] Playtime live — sessionStartedAt ter-expose ✓");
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

    // Re-create player untuk test event baru
    await processCollectorEvent({
        type: "join",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        timestamp: Date.now(),
    });

    // 5) XP Update → level & xpProgress tersimpan, event tercatat
    await processCollectorEvent({
        type: "xp_update",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        level: 5,
        xpProgress: 75,
        timestamp: Date.now(),
    });
    player = await prisma.player.findUnique({
        where: { xuid: TEST_XUID },
        include: { stats: true, events: true },
    });
    assert(player.stats?.level === 5, "xp_update level = 5");
    assert(player.stats?.xpProgress === 75, "xp_update xpProgress = 75");
    const xpEvent = player.events.find((e) => e.type === "xp_update");
    assert(xpEvent !== null, "event xp_update ada");
    const xpMeta = xpEvent.metadata ? JSON.parse(xpEvent.metadata) : null;
    assert(xpMeta?.level === 5, "xp_update metadata.level = 5");
    assert(xpMeta?.xpProgress === 75, "xp_update metadata.xpProgress = 75");
    console.log("[5] XP Update → level=5, xpProgress=75, event+metadata ✓");

    // 6) Item Collect → item count bertambah, event tercatat
    await processCollectorEvent({
        type: "item_collect",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        itemStatKey: "diamond",
        count: 3,
        dimension: "overworld",
        timestamp: Date.now(),
    });
    await processCollectorEvent({
        type: "item_collect",
        player: { name: TEST_NAME, xuid: TEST_XUID },
        itemStatKey: "iron_ingot",
        count: 10,
        dimension: "overworld",
        timestamp: Date.now(),
    });
    player = await prisma.player.findUnique({
        where: { xuid: TEST_XUID },
        include: { stats: true, events: true },
    });
    assert(player.stats?.diamond === 3, "item_collect diamond = 3");
    assert(player.stats?.ironIngot === 10, "item_collect ironIngot = 10");
    assert(player.stats?.goldIngot === 0, "item_collect goldIngot = 0 (belum ada)");
    const itemEvents = player.events.filter((e) => e.type === "item_collect");
    assert(itemEvents.length >= 2, "setidaknya 2 event item_collect");
    console.log("[6] Item Collect → diamond=3, ironIngot=10, goldIngot=0 ✓");

    // 7) Role default → "Member"
    assert(player.role === "Member", "role default = Member");
    console.log("[7] Role default → Member ✓");

    // Bersihkan data test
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