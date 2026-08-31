import { createServer } from "node:http";
import { app } from "../app.js";
import { initSocket } from "../socket/index.js";
import { prisma } from "../lib/prisma.js";
import { loadEnv } from "../lib/loadEnv.js";
import { AppError } from "../lib/app-error.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import { processCollectorEvent } from "../services/collectorService.js";
loadEnv();
const SECRET = "security-test-secret";
const XUID = "security-test-xuid-0001";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
/** Cari field "xuid" dengan nilai non-null di objek (rekursif). */
function findNonNullXuid(obj) {
    if (Array.isArray(obj))
        return obj.some(findNonNullXuid);
    if (obj !== null && typeof obj === "object") {
        for (const [key, value] of Object.entries(obj)) {
            if (key === "xuid" && value !== null)
                return true;
            if (findNonNullXuid(value))
                return true;
        }
    }
    return false;
}
async function main() {
    process.env.MINECRAFT_EVENT_SECRET = SECRET;
    // Bersihkan data test
    await prisma.player.deleteMany({ where: { xuid: XUID } });
    // Seed player (privasi test)
    await processCollectorEvent({
        type: "join",
        player: { name: "SecurityTest", xuid: XUID },
        timestamp: Date.now(),
    });
    const player = await prisma.player.findUniqueOrThrow({ where: { xuid: XUID } });
    console.log("=== TOMODAKI Security & Privacy Test ===");
    const server = createServer(app);
    initSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const base = `http://localhost:${port}`;
    // -------------------------------------------------------------------------
    // 1) PRIVACY — public response tidak mengekspos XUID / secret
    // -------------------------------------------------------------------------
    const onlineRes = await fetch(`${base}/api/players/online`);
    const onlineJson = (await onlineRes.json());
    assert(!findNonNullXuid(onlineJson), "players/online tidak expose XUID");
    const profileRes = await fetch(`${base}/api/players/${player.id}`);
    const profileJson = (await profileRes.json());
    assert(!findNonNullXuid(profileJson), "player profile tidak expose XUID");
    const rawProfile = JSON.stringify(profileJson);
    const forbidden = [
        "PTERODACTYL",
        "apiKey",
        "api_key",
        "pterodactyl",
        "secret",
    ];
    for (const word of forbidden) {
        assert(!rawProfile.toLowerCase().includes(word.toLowerCase()), `tidak mengandung "${word}"`);
    }
    console.log("[1] Privasi: XUID null, tanpa secret/credential ✓");
    // -------------------------------------------------------------------------
    // 2) AUTH — internal event endpoint terlindungi
    // -------------------------------------------------------------------------
    const noAuth = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            type: "join",
            player: { name: "X", xuid: null },
            timestamp: Date.now(),
        }),
    });
    assert(noAuth.status === 401, "tanpa token → 401");
    const wrongAuth = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Event-Secret": "wrong" },
        body: JSON.stringify({
            type: "join",
            player: { name: "X", xuid: null },
            timestamp: Date.now(),
        }),
    });
    assert(wrongAuth.status === 401, "token salah → 401");
    const okAuth = await fetch(`${base}/api/minecraft/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Event-Secret": SECRET },
        body: JSON.stringify({
            type: "join",
            player: { name: "SecurityAuthTest", xuid: "security-test-auth" },
            timestamp: Date.now(),
        }),
    });
    assert(okAuth.status === 200, "token benar → 200");
    console.log("[2] Internal endpoint: tanpa/salah token → 401, benar → 200 ✓");
    // -------------------------------------------------------------------------
    // 3) RATE LIMIT — unit test middleware
    // -------------------------------------------------------------------------
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const mockReq = { ip: "10.9.8.7" };
    const mockRes = {};
    let limiterError = null;
    const nextFn = (err) => {
        limiterError = err ?? null;
    };
    limiter(mockReq, mockRes, nextFn);
    limiter(mockReq, mockRes, nextFn);
    assert(limiterError === null, "2 request pertama lolos");
    limiter(mockReq, mockRes, nextFn);
    assert(limiterError instanceof AppError && limiterError.statusCode === 429, "request ke-3 → 429");
    console.log("[3] Rate limit: request ke-3 → 429 ✓");
    // -------------------------------------------------------------------------
    // 4) REQUEST SIZE + INVALID JSON
    // -------------------------------------------------------------------------
    const bigBody = JSON.stringify({ data: "x".repeat(200_000) });
    const tooBig = await fetch(`${base}/api/health`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bigBody,
    });
    assert(tooBig.status === 413, "payload >100kb → 413");
    const badJson = await fetch(`${base}/api/health`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalid json",
    });
    assert(badJson.status === 400, "JSON invalid → 400");
    console.log("[4] Payload besar → 413; JSON invalid → 400 ✓");
    // -------------------------------------------------------------------------
    // 5) INTERNAL PATH tidak bocor (404 generic)
    // -------------------------------------------------------------------------
    const notFound = await fetch(`${base}/api/nonexistent`);
    const notFoundJson = (await notFound.json());
    assert(notFound.status === 404, "path unknown → 404");
    assert(notFoundJson.error?.code === "NOT_FOUND", "404 format konsisten");
    console.log("[5] 404 generic, tanpa bocor path internal ✓");
    server.close();
    // Bersihkan
    await prisma.player.deleteMany({
        where: { xuid: { in: [XUID, "security-test-auth"] } },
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
//# sourceMappingURL=security-test.js.map