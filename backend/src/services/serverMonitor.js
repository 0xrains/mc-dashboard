import { broadcaster } from "../socket/broadcaster.js";
import { logger } from "../utils/logger.js";
import { getServerResources, isPterodactylConfigured, } from "./pterodactylService.js";
// ---------------------------------------------------------------------------
// Server Resource Monitor — polling Pterodactyl secara berkala di backend.
// Frontend TIDAK polling langsung ke Pterodactyl; ia menerima data via
// Socket.IO (broadcast) dan REST.
// ---------------------------------------------------------------------------
let timer = null;
let lastResources = null;
export function getLastResources() {
    return lastResources;
}
/** Mulai polling dengan interval (ms). Idempoten — aman dipanggil berkali-kali. */
export function startServerMonitor(intervalMs) {
    if (timer !== null)
        return;
    logger.info(`Server resource monitor dimulai (interval ${intervalMs}ms)`);
    void tick();
    timer = setInterval(() => {
        void tick();
    }, intervalMs);
}
export function stopServerMonitor() {
    if (timer !== null) {
        clearInterval(timer);
        timer = null;
    }
}
async function tick() {
    if (!isPterodactylConfigured()) {
        // Belum dikonfigurasi — jangan spam error, tunggu sampai dikonfigurasi.
        return;
    }
    try {
        const resources = await getServerResources();
        lastResources = resources;
        // Broadcast realtime
        broadcaster.serverResources(resources);
    }
    catch (error) {
        logger.error("Gagal mengambil resource dari Pterodactyl", error);
    }
}
//# sourceMappingURL=serverMonitor.js.map