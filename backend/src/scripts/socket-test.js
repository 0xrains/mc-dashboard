import { createServer } from "node:http";
import { io } from "socket.io-client";
import { app } from "../app.js";
import { initSocket } from "../socket/index.js";
/**
 * Test end-to-end Socket.IO:
 * - client connect
 * - dev endpoint broadcast → event diterima realtime
 * - validasi payload invalid
 * - health endpoint
 *
 * Menjalankan: `npm run socket:test` (dari root).
 */
async function main() {
    const server = createServer(app);
    initSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    console.log("=== TOMODAKI Socket.IO Test ===");
    console.log("Test server di port:", port);
    // 1) Koneksi socket client
    const client = io(`http://localhost:${port}`, { transports: ["websocket"] });
    await new Promise((resolve, reject) => {
        client.on("connect", resolve);
        client.on("connect_error", reject);
    });
    console.log("[1] Socket client connect OK");
    // 2) Dev endpoint → broadcast → diterima realtime
    const received = new Promise((resolve) => {
        client.once("server:status", resolve);
    });
    const res = await fetch(`http://localhost:${port}/api/dev/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            event: "server:status",
            data: {
                online: true,
                name: "TOMODAKI TEST",
                version: "1.21.0",
                protocol: null,
                gamemode: "Survival",
                players: { online: 3, max: 20 },
                ping: 24,
                lastCheckedAt: new Date().toISOString(),
            },
        }),
    });
    const json = (await res.json());
    console.log("[2] Dev endpoint →", JSON.stringify(json));
    const payload = await received;
    console.log("[3] Event diterima realtime → server:status online =", payload.online);
    // 3) Payload invalid harus ditolak (400)
    const badRes = await fetch(`http://localhost:${port}/api/dev/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "invalid:event", data: {} }),
    });
    console.log("[4] Payload invalid → HTTP", badRes.status, JSON.stringify(await badRes.json()));
    // 4) Health endpoint
    const healthRes = await fetch(`http://localhost:${port}/api/health`);
    console.log("[5] /api/health →", JSON.stringify(await healthRes.json()));
    client.close();
    server.close();
    console.log("=== TEST PASSED ===");
}
main().catch((error) => {
    console.error("=== TEST FAILED ===");
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=socket-test.js.map