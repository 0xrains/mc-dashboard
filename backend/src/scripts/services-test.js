import { loadEnv } from "../lib/loadEnv.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/app-error.js";
import { handlePlayerJoin, handlePlayerLeave, handlePlayerSpawn, handlePlayerDimensionChange, handlePlayerDeath, handlePlayerMobKill, getPlayerStats, getLeaderboard, getRecentActivity, finishPlayerSession, } from "../services/index.js";
loadEnv();
const TEST_XUID_A = "test-xuid-svc-0001";
const TEST_NAME_A = "ServiceTestA";
const TEST_XUID_B = "test-xuid-svc-0002";
const TEST_NAME_B = "ServiceTestB";
let playerAId;
async function main() {
    console.log("=== TOMODAKI Service Layer Test ===");
    // Bersihkan data test sebelumnya
    await prisma.player.deleteMany({
        where: { xuid: { in: [TEST_XUID_A, TEST_XUID_B] } },
    });
    // 1. Join player A
    const joinA = await handlePlayerJoin(TEST_XUID_A, TEST_NAME_A);
    playerAId = joinA.player.id;
    console.log("[1] Player A join:", joinA.player.name, "→ online:", joinA.player.online);
    // 2. Join player B
    const joinB = await handlePlayerJoin(TEST_XUID_B, TEST_NAME_B);
    const playerBId = joinB.player.id;
    console.log("[2] Player B join:", joinB.player.name, "→ online:", joinB.player.online);
    // 3. Spawn player A
    await handlePlayerSpawn(playerAId, "overworld", false);
    const spawnCheck = await prisma.player.findUnique({ where: { id: playerAId } });
    console.log("[3] Spawn A →", spawnCheck?.currentDimension);
    // 4. Dimension change
    await handlePlayerDimensionChange(playerAId, "nether", "overworld");
    const dimCheck = await prisma.player.findUnique({ where: { id: playerAId } });
    console.log("[4] Dimension A →", dimCheck?.currentDimension);
    // 5. Mob kill
    await handlePlayerMobKill(playerAId, "zombie", "nether");
    const statsAfterMob = await getPlayerStats(prisma, playerAId);
    console.log("[5] Mob kill A → mobKills:", statsAfterMob?.mobKills);
    // 6. Death tanpa killer
    await handlePlayerDeath(playerAId, "lava", "nether", null);
    const statsAfterDeath = await getPlayerStats(prisma, playerAId);
    console.log("[6] Death A (lava) → deaths:", statsAfterDeath?.deaths);
    // 7. Death dengan killer (B kill A)
    await handlePlayerDeath(playerAId, "player", "nether", playerBId);
    const statsA = await getPlayerStats(prisma, playerAId);
    const statsB = await getPlayerStats(prisma, playerBId);
    console.log("[7] B kill A → A.deaths:", statsA?.deaths, "| B.playerKills:", statsB?.playerKills);
    // 8. Leave A
    const leaveA = await handlePlayerLeave(playerAId);
    console.log("[8] Leave A → playtime:", leaveA.session.playtimeSeconds, "s", "| online:", leaveA.player.online);
    // 9. Leave B
    const leaveB = await handlePlayerLeave(playerBId);
    console.log("[9] Leave B → playtime:", leaveB.session.playtimeSeconds, "s");
    // 10. Leaderboard
    const boardDeaths = await getLeaderboard(prisma, "deaths", 5);
    const boardKills = await getLeaderboard(prisma, "playerKills", 5);
    console.log("[10] Leaderboard deaths:", boardDeaths.map((e) => `${e.name}:${e.value}`).join(", "));
    console.log("    Leaderboard playerKills:", boardKills.map((e) => `${e.name}:${e.value}`).join(", "));
    // 11. Recent activity
    const recent = await getRecentActivity(prisma, 10);
    console.log("[11] Recent activity count:", recent.length);
    console.log("    Latest:", recent[0]?.type, "|", recent[0]?.player?.name);
    // 12. Error handling — finishPlayerSession tanpa sesi aktif
    try {
        await finishPlayerSession(prisma, playerAId);
        console.error("[12] FAIL: seharusnya error");
    }
    catch (error) {
        const ok = error instanceof AppError && error.code === "NO_ACTIVE_SESSION";
        console.log("[12] Error handling →", ok ? "OK" : "FAIL", error instanceof AppError ? `(${error.code})` : "");
    }
    // 13. Transaksi rollback — playerId tidak valid
    try {
        await handlePlayerDeath("nonexistent-id", "test", "overworld", null);
        console.error("[13] FAIL: seharusnya error FK");
    }
    catch (error) {
        console.log("[13] Transaksi rollback →", error instanceof AppError ? `AppError ${error.code}` : "OK (FK/Prisma error)");
    }
    // Bersihkan data test
    await prisma.player.deleteMany({
        where: { xuid: { in: [TEST_XUID_A, TEST_XUID_B] } },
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
//# sourceMappingURL=services-test.js.map