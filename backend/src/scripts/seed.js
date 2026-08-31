import { loadEnv } from "../lib/loadEnv.js";
import { prisma } from "../lib/prisma.js";
import { processCollectorEvent } from "../services/collectorService.js";
loadEnv();
/**
 * Seed data demo untuk development dashboard.
 * Menjalankan: `npm run seed` (dari root).
 * Hapus dengan: hapus player xuid seed-* (cascade menghapus stats/session/event).
 */
const SEED_PLAYERS = [
    { name: "Rains", xuid: "seed-001" },
    { name: "Steve", xuid: "seed-002" },
    { name: "Alex", xuid: "seed-003" },
];
async function main() {
    const now = Date.now();
    const s = (offsetMs) => now - offsetMs;
    // Join semua player
    for (let i = 0; i < SEED_PLAYERS.length; i++) {
        await processCollectorEvent({
            type: "join",
            player: SEED_PLAYERS[i],
            timestamp: s(60_000 - i * 5_000),
        });
    }
    // Activity beragam
    await processCollectorEvent({
        type: "spawn",
        player: SEED_PLAYERS[0],
        dimension: "overworld",
        timestamp: s(45_000),
    });
    await processCollectorEvent({
        type: "dimension_change",
        player: SEED_PLAYERS[1],
        fromDimension: "overworld",
        toDimension: "nether",
        timestamp: s(40_000),
    });
    await processCollectorEvent({
        type: "death",
        player: SEED_PLAYERS[2],
        cause: "zombie",
        dimension: "overworld",
        timestamp: s(30_000),
    });
    await processCollectorEvent({
        type: "death",
        player: SEED_PLAYERS[0],
        cause: "player",
        dimension: "nether",
        targetPlayer: SEED_PLAYERS[1],
        timestamp: s(20_000),
    });
    await processCollectorEvent({
        type: "mob_kill",
        player: SEED_PLAYERS[0],
        mobType: "zombie",
        dimension: "overworld",
        timestamp: s(10_000),
    });
    console.log("Seed selesai — 3 player + activity demo dibuat.");
}
main()
    .catch((error) => {
    console.error("=== SEED FAILED ===");
    console.error(error);
    process.exitCode = 1;
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map