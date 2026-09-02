import dgram from "node:dgram";
import { prisma } from "../lib/prisma.js";
import { broadcaster } from "../socket/broadcaster.js";
import { logger } from "../utils/logger.js";
import { getLastResources } from "./serverMonitor.js";
import { createSnapshot } from "./serverSnapshotService.js";
import { reconcileOnlineState } from "./reconcileService.js";
import { getServerConfig, updateServerVersion } from "./serverConfigService.js";
// ---------------------------------------------------------------------------
// Minecraft Bedrock Server Ping — protocol RakNet Unconnected Ping (0x01)
//
// Bedrock tidak menggunakan query standar Java; satu-satunya cara untuk
// mendapatkan status server adalah dengan mengirim Unconnected Ping dan
// mem-parsing MOTD dari response Unconnected Pong (0x1c).
//
// Format MOTD: "MCPE;<name>;<protocol>;<version>;<online>;<max>;<serverId>;<subMotd>;<gameMode>;..."
// ---------------------------------------------------------------------------
const RAKNET_MAGIC = Buffer.from("00ffff00fefefefefdfdfdfd12345678", "hex");
const PING_TIMEOUT_MS = 5000;
function sendUnconnectedPing(host, port, timeoutMs) {
    return new Promise((resolve, reject) => {
        const socket = dgram.createSocket("udp4");
        const sentAt = Date.now();
        // Packet: 0x01 + timestamp(8) + magic(16) + clientGuid(8)
        const packet = Buffer.alloc(33);
        packet.writeUInt8(0x01, 0);
        packet.writeBigUInt64BE(BigInt(sentAt), 1);
        RAKNET_MAGIC.copy(packet, 9);
        packet.writeBigUInt64BE(0n, 25);
        let settled = false;
        const cleanup = () => {
            clearTimeout(timer);
            socket.close();
        };
        const timer = setTimeout(() => {
            if (settled)
                return;
            settled = true;
            cleanup();
            reject(new Error("Ping timeout"));
        }, timeoutMs);
        socket.on("error", (err) => {
            if (settled)
                return;
            settled = true;
            cleanup();
            reject(err);
        });
        socket.on("message", (msg) => {
            if (settled)
                return;
            if (msg.length < 35 || msg[0] !== 0x1c)
                return;
            const magic = msg.subarray(17, 33);
            if (!magic.equals(RAKNET_MAGIC))
                return;
            const strLen = msg.readUInt16BE(33);
            const motd = msg.subarray(35, 35 + strLen).toString("utf8");
            settled = true;
            cleanup();
            resolve({ motd, pingMs: Date.now() - sentAt });
        });
        socket.send(packet, port, host, (err) => {
            if (err && !settled) {
                settled = true;
                cleanup();
                reject(err);
            }
        });
    });
}
function parseMotd(motd) {
    const parts = motd.split(";");
    const toNum = (s) => {
        if (s === undefined || s.trim() === "")
            return null;
        const n = Number(s);
        return Number.isFinite(n) ? n : null;
    };
    return {
        name: (parts[1]?.trim() ?? null) || null,
        protocol: toNum(parts[2]),
        version: (parts[3]?.trim() ?? null) || null,
        online: toNum(parts[4]) ?? 0,
        max: toNum(parts[5]) ?? 0,
        gamemode: (parts[8]?.trim() ?? null) || null,
    };
}
// ---------------------------------------------------------------------------
// Ping Server — public API
// ---------------------------------------------------------------------------
/**
 * Ping Minecraft Bedrock server dan kembalikan ServerStatus.
 * TIDAK pernah throw — jika timeout/error, kembalikan status offline.
 */
export async function pingServer() {
    const host = process.env.MINECRAFT_HOST ?? "127.0.0.1";
    const port = Number(process.env.MINECRAFT_PORT ?? 19132);
    const serverConfig = await getServerConfig();
    // Saat offline, konfigurasi & versi terakhir tetap dikirim (persist di DB)
    // agar user yang baru membuka dashboard tetap melihat nilai sebelumnya.
    const offline = (cfg) => ({
        online: false,
        name: null,
        version: cfg.version,
        protocol: null,
        gamemode: cfg.gamemode,
        difficulty: cfg.difficulty,
        allowCheats: cfg.allowCheats,
        worldDay: cfg.worldDay,
        players: { online: 0, max: 0 },
        ping: null,
        lastCheckedAt: new Date().toISOString(),
    });
    try {
        const { motd, pingMs } = await sendUnconnectedPing(host, port, PING_TIMEOUT_MS);
        const info = parseMotd(motd);
        // Persist versi server (untuk ditampilkan saat offline / backend restart).
        await updateServerVersion(info.version);
        return {
            online: true,
            name: info.name,
            version: info.version ?? "Unknown",
            protocol: info.protocol,
            // Gamemode dari server.properties (authoritative); fallback ke MOTD ping.
            gamemode: serverConfig.gamemode ?? info.gamemode,
            // Ping Bedrock TIDAK membawa difficulty — ambil dari server.properties via companion.
            difficulty: serverConfig.difficulty,
            allowCheats: serverConfig.allowCheats,
            worldDay: serverConfig.worldDay,
            players: { online: info.online, max: info.max },
            ping: pingMs,
            lastCheckedAt: new Date().toISOString(),
        };
    }
    catch {
        return offline(serverConfig);
    }
}
// ---------------------------------------------------------------------------
// Status Monitor — polling + broadcast + snapshot
// ---------------------------------------------------------------------------
let cachedStatus = null;
let statusTimer = null;
let previousOnline = null; // TASK 37 — deteksi transisi server restart
export function getCachedStatus() {
    return cachedStatus;
}
export function startServerStatusMonitor(intervalMs) {
    if (statusTimer !== null)
        return;
    logger.info(`Minecraft status monitor dimulai (interval ${intervalMs}ms)`);
    void statusTick();
    statusTimer = setInterval(() => {
        void statusTick();
    }, intervalMs);
}
export function stopServerStatusMonitor() {
    if (statusTimer !== null) {
        clearInterval(statusTimer);
        statusTimer = null;
    }
}
async function statusTick() {
    try {
        const status = await pingServer();
        cachedStatus = status;
        // Broadcast realtime
        broadcaster.serverStatus(status);
        // TASK 37 — Deteksi transisi online → offline (server down/restart)
        if (previousOnline === true && !status.online) {
            logger.warn("Minecraft server terdeteksi offline — reconcile player state");
            await reconcileOnlineState();
        }
        previousOnline = status.online;
        // Simpan snapshot dengan player count + resource Pterodactyl (jika tersedia)
        const resources = getLastResources();
        await createSnapshot(prisma, {
            onlinePlayers: status.players.online,
            maxPlayers: status.players.max,
            cpuPercent: resources?.cpuPercent ?? null,
            memoryBytes: resources?.memoryBytes ?? null,
            diskBytes: resources?.diskBytes ?? null,
        });
    }
    catch (error) {
        logger.error("Gagal ping Minecraft server", error);
    }
}
//# sourceMappingURL=minecraftPingService.js.map