import { createServer } from "node:http";
import { io } from "socket.io-client";
import { app } from "../app.js";
import { initSocket } from "../socket/index.js";
import { prisma } from "../lib/prisma.js";
import { loadEnv } from "../lib/loadEnv.js";
loadEnv();
const SECRET = "ingestion-test-secret";
const XUID = "ingestion-test-xuid-0001";
const TEST_EVENT_ID = "ingestion-test-join-1";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
async function main() {
    process.env.MINECRAFT_EVENT_SECRET = SECRET;
    // Bersihkan data test
    await prisma.player.deleteMany({ where: { xuid: XUID } });
    await prisma.processedEvent.deleteMany({
        where: { id: { startsWith: "ingestion-test-" } },
    });
    const server = createServer(app);
    initSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const base = `http://localhost:${port}`;
    console.log("=== TOMODAKI Ingestion E2E Test ===");
    console.log("Test server di port:", port);
    // Socket client untuk verifikasi broadcast realtime
    const client = io(`http://localhost:${port}`, { transports: ["websocket"] });
    await new Promise((resolve, reject) => {
        client.on("connect", resolve);
        client.on("connect_error", reject);
    });
    // 1) Event valid → 200 + socket player:join
    const joinReceived = new Promise((resolve) => {
        client.once("player:join", (data) => resolve(data.name));
    });
    const res1 = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Event-Secret": SECRET,
        },
        body: JSON.stringify({
            id: TEST_EVENT_ID,
            type: "join",
            player: { name: "IngestTest", xuid: XUID },
            timestamp: Date.now(),
        }),
    });
    const json1 = (await res1.json());
    const socketName = await joinReceived;
    assert(res1.status === 200 && json1.ok, "valid event 200");
    assert(socketName === "IngestTest", "socket player:join diterima");
    console.log("[1] Event valid diterima → 200 + socket player:join ✓");
    // 2) Event tanpa secret → 401
    const res2 = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            type: "join",
            player: { name: "X", xuid: null },
            timestamp: Date.now(),
        }),
    });
    assert(res2.status === 401, "tanpa auth 401");
    console.log("[2] Event tanpa auth → 401 ✓");
    // 3) Event malformed → 400
    const res3 = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Event-Secret": SECRET,
        },
        body: JSON.stringify({ type: "bogus", player: { name: "X" } }),
    });
    assert(res3.status === 400, "malformed 400");
    console.log("[3] Event malformed → 400 ✓");
    // 4) Timestamp invalid → 400
    const res4 = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Event-Secret": SECRET,
        },
        body: JSON.stringify({
            type: "join",
            player: { name: "X", xuid: null },
            timestamp: Date.now() - 10 * 60 * 1000,
        }),
    });
    assert(res4.status === 400, "timestamp invalid 400");
    console.log("[4] Timestamp invalid → 400 ✓");
    // 5) Duplicate event id → diproses sekali, joins=1
    const res5 = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Event-Secret": SECRET,
        },
        body: JSON.stringify({
            id: TEST_EVENT_ID,
            type: "join",
            player: { name: "IngestTest", xuid: XUID },
            timestamp: Date.now(),
        }),
    });
    const json5 = (await res5.json());
    assert(json5.deduped === true, "deduped = true");
    const player = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID } });
    const stats = await prisma.playerStats.findUnique({ where: { playerId: player.id } });
    assert(stats?.joins === 1, "joins tetap 1 (tidak double)");
    console.log("[5] Duplicate event → deduped=true, joins tetap 1 ✓");
    // Bersihkan
    await prisma.player.deleteMany({ where: { xuid: XUID } });
    await prisma.processedEvent.deleteMany({
        where: { id: { startsWith: "ingestion-test-" } },
    });
    client.close();
    server.close();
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
//# sourceMappingURL=ingestion-test.js.map