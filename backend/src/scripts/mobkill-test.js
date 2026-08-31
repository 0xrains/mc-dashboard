import { prisma } from "../lib/prisma.js";
import { processCollectorEvent } from "../services/collectorService.js";
const XUID = "mobkill-test-xuid";
const NAME = "MobKillTest";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
async function main() {
    console.log("=== TOMODAKI Mob Kill Test ===");
    // Bersihkan data test
    await prisma.player.deleteMany({ where: { xuid: XUID } });
    // Join player
    await processCollectorEvent({
        type: "join",
        player: { name: NAME, xuid: XUID },
        timestamp: Date.now(),
    });
    const player = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID } });
    console.log("[setup] Player:", player.name, "| id:", player.id);
    // --- Mode 1: STORE_MOB_KILL_EVENTS=true → stat + event detail tersimpan ---
    process.env.STORE_MOB_KILL_EVENTS = "true";
    await processCollectorEvent({
        type: "mob_kill",
        player: { name: NAME, xuid: XUID },
        mobType: "zombie",
        dimension: "overworld",
        timestamp: Date.now(),
    });
    let stats = await prisma.playerStats.findUnique({ where: { playerId: player.id } });
    let mobEvents = await prisma.playerEvent.findMany({
        where: { playerId: player.id, type: "mob_kill" },
    });
    assert(stats?.mobKills === 1, "mobKills = 1 (zombie)");
    assert(mobEvents.length === 1 && mobEvents[0]?.mobType === "zombie", "event mob_kill zombie tersimpan");
    console.log("[1] store=true → mobKills:", stats?.mobKills, "| events:", mobEvents.length, "✓");
    // --- Mode 2: STORE_MOB_KILL_EVENTS=false → stat bertambah, event tidak disimpan ---
    process.env.STORE_MOB_KILL_EVENTS = "false";
    await processCollectorEvent({
        type: "mob_kill",
        player: { name: NAME, xuid: XUID },
        mobType: "cow",
        dimension: "overworld",
        timestamp: Date.now(),
    });
    stats = await prisma.playerStats.findUnique({ where: { playerId: player.id } });
    mobEvents = await prisma.playerEvent.findMany({
        where: { playerId: player.id, type: "mob_kill" },
    });
    assert(stats?.mobKills === 2, "mobKills = 2 (cow) — stat tetap bertambah");
    assert(mobEvents.length === 1, "event mob_kill TIDAK bertambah (store=false)");
    console.log("[2] store=false → mobKills:", stats?.mobKills, "| events:", mobEvents.length, "✓");
    // --- Player kill TIDAK dihitung sebagai mob kill ---
    const killerXuid = "mobkill-test-killer";
    await processCollectorEvent({
        type: "join",
        player: { name: "Killer", xuid: killerXuid },
        timestamp: Date.now(),
    });
    await processCollectorEvent({
        type: "death",
        player: { name: NAME, xuid: XUID },
        cause: "player",
        dimension: "overworld",
        targetPlayer: { name: "Killer", xuid: killerXuid },
        timestamp: Date.now(),
    });
    const statsVictim = await prisma.playerStats.findUnique({ where: { playerId: player.id } });
    const killer = await prisma.player.findUniqueOrThrow({ where: { xuid: killerXuid } });
    const killerStats = await prisma.playerStats.findUnique({ where: { playerId: killer.id } });
    assert(statsVictim?.mobKills === 2, "mobKills victim tetap 2 (player kill tidak menambah mob kill)");
    assert(killerStats?.playerKills === 1, "killer playerKills = 1");
    console.log("[3] Player kill tidak dihitung sebagai mob kill ✓ (mobKills tetap 2, playerKills=1)");
    // Bersihkan
    await prisma.player.deleteMany({
        where: { xuid: { in: [XUID, killerXuid] } },
    });
    delete process.env.STORE_MOB_KILL_EVENTS;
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
//# sourceMappingURL=mobkill-test.js.map