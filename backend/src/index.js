import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { startServerStatusMonitor } from "./services/minecraftPingService.js";
import { reconcileOnlineState } from "./services/reconcileService.js";
import { startServerMonitor } from "./services/serverMonitor.js";
import { initSocket } from "./socket/index.js";
import { logger } from "./utils/logger.js";
const server = createServer(app);
// Inisialisasi Socket.IO pada HTTP server
initSocket(server);
// ---------------------------------------------------------------------------
// Start server — hanya ketika dijalankan langsung (bukan di-import oleh test)
// ---------------------------------------------------------------------------
const isMainModule = process.argv[1] !== undefined &&
    import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule) {
    void (async () => {
        // TASK 36 — Reconcile online state saat startup:
        // tutup sesi lama & tandai player offline (hindari ghost player).
        await reconcileOnlineState();
        // Mulai polling resource server (Pterodactyl) + status Minecraft (ping) — idempoten
        startServerMonitor(env.SERVER_POLL_INTERVAL_MS);
        startServerStatusMonitor(env.MINECRAFT_POLL_INTERVAL_MS);
        server.listen(env.PORT, () => {
            logger.info(`TOMODAKI Dashboard API berjalan di http://localhost:${env.PORT} (${env.NODE_ENV})`);
        });
    })();
}
export { app, server };
//# sourceMappingURL=index.js.map