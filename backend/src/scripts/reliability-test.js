import { createServer } from "node:http";
import { app } from "../app.js";
import { initSocket } from "../socket/index.js";
import { prisma } from "../lib/prisma.js";
import { loadEnv } from "../lib/loadEnv.js";
import { processCollectorEvent } from "../services/collectorService.js";
import { reconcileOnlineState } from "../services/reconcileService.js";
loadEnv();
const SECRET = "reliability-test-secret";
const XUID_A = "reliability-test-a";
const XUID_B = "reliability-test-b";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
async function postEvent(base, body) {
    return fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Event-Secret": SECRET,
        },
        body: JSON.stringify(body),
    });
}
async function main() {
    process.env.MINECRAFT_EVENT_SECRET = SECRET;
    // Bersihkan data test sebelumnya
    await prisma.player.deleteMany({ where: { xuid: { in: [XUID_A, XUID_B] } } });
    await prisma.processedEvent.deleteMany({
        where: { id: { startsWith: "reliability-" } },
    });
    console.log("=== TOMODAKI Reliability Test ===");
    // ==========================================================================
    //  BAGIAN A — Reconcile Online State (TASK 36)
    // ==========================================================================
    await processCollectorEvent({
        type: "join",
        player: { name: "ReliabilityA", xuid: XUID_A },
        timestamp: Date.now(),
    });
    await processCollectorEvent({
        type: "join",
        player: { name: "ReliabilityB", xuid: XUID_B },
        timestamp: Date.now(),
    });
    const aBefore = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID_A } });
    assert(aBefore.online === true, "A online sebelum reconcile");
    const result = await reconcileOnlineState();
    assert(result.sessionsClosed === 2, "2 sesi ditutup");
    assert(result.playersClosed === 2, "2 player di-offline-kan");
    const aAfter = await prisma.player.findUnique({
        where: { xuid: XUID_A },
        include: { sessions: true },
    });
    assert(aAfter?.online === false, "A offline setelah reconcile");
    assert(aAfter?.sessions[0]?.leftAt !== null, "session A ditutup");
    assert((aAfter?.sessions[0]?.playtimeSeconds ?? -1) >= 0, "playtime A terhitung");
    console.log("[A] Reconcile: 2 sesi ditutup, 2 player offline ✓");
    // ==========================================================================
    //  BAGIAN B — Deduplication (TASK 38) — via endpoint /api/minecraft/events
    // ==========================================================================
    const server = createServer(app);
    initSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const base = `http://localhost:${port}`;
    // 1) Death event (id sama dikirim 2x → diproses sekali)
    const deathBody = {
        id: "reliability-death-1",
        type: "death",
        player: { name: "ReliabilityA", xuid: XUID_A },
        cause: "lava",
        dimension: "overworld",
        timestamp: Date.now(),
    };
    const r1 = await postEvent(base, deathBody);
    const j1 = (await r1.json());
    assert(j1.deduped === false, "death pertama tidak dedup");
    const r2 = await postEvent(base, deathBody);
    const j2 = (await r2.json());
    assert(j2.deduped === true, "death duplikat deduped");
    // 2) Death dengan killer (player_kill) — duplikat tidak double-count
    const killBody = {
        id: "reliability-death-2",
        type: "death",
        player: { name: "ReliabilityA", xuid: XUID_A },
        cause: "player",
        dimension: "nether",
        targetPlayer: { name: "ReliabilityB", xuid: XUID_B },
        timestamp: Date.now(),
    };
    await postEvent(base, killBody); // pertama → diproses
    const r3 = await postEvent(base, killBody); // kedua → dedup
    const j3 = (await r3.json());
    assert(j3.deduped === true, "kill duplikat deduped");
    // Verifikasi statistik — tidak ada double-count
    const aStats = await prisma.player.findUnique({
        where: { xuid: XUID_A },
        include: { stats: true },
    });
    const bStats = await prisma.player.findUnique({
        where: { xuid: XUID_B },
        include: { stats: true },
    });
    assert(aStats?.stats?.deaths === 2, "A deaths = 2 (lava + player), bukan 4 (double)");
    assert(bStats?.stats?.playerKills === 1, "B playerKills = 1, bukan 2 (double)");
    console.log("[B] Dedup: death 2x → deaths 2; kill 2x → playerKills 1 ✓");
    server.close();
    // Bersihkan
    await prisma.player.deleteMany({ where: { xuid: { in: [XUID_A, XUID_B] } } });
    await prisma.processedEvent.deleteMany({
        where: { id: { startsWith: "reliability-" } },
    });
    delete process.env.MINECRAFT_EVENT_SECRET;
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
//# sourceMappingURL=reliability-test.js.map