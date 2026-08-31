import dgram from "node:dgram";
import { pingServer } from "../services/minecraftPingService.js";
const RAKNET_MAGIC = Buffer.from("00ffff00fefefefefdfdfdfd12345678", "hex");
const MOTD = "MCPE;TOMODAKI SERVER;766;1.21.2;8;20;1234567890;TOMODAKI;Survival;1;19132;19133";
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
/** Mock UDP server yang merespons Unconnected Ping dengan Unconnected Pong. */
function startMockServer() {
    return new Promise((resolve) => {
        const mock = dgram.createSocket("udp4");
        mock.on("message", (msg, rinfo) => {
            if (msg[0] !== 0x01)
                return;
            const motdBuf = Buffer.from(MOTD, "utf8");
            const pong = Buffer.alloc(35 + motdBuf.length);
            pong.writeUInt8(0x1c, 0);
            msg.copy(pong, 1, 1, 9); // echo timestamp ping
            pong.writeBigUInt64BE(BigInt(999), 9); // server guid
            RAKNET_MAGIC.copy(pong, 17);
            pong.writeUInt16BE(motdBuf.length, 33);
            motdBuf.copy(pong, 35);
            mock.send(pong, rinfo.port, rinfo.address);
        });
        mock.bind(0, "127.0.0.1", () => {
            resolve({ port: mock.address().port, close: () => mock.close() });
        });
    });
}
const ORIG_HOST = process.env.MINECRAFT_HOST;
const ORIG_PORT = process.env.MINECRAFT_PORT;
async function main() {
    console.log("=== TOMODAKI Minecraft Ping Test ===");
    // 1) Mock server → online terdeteksi
    const mock = await startMockServer();
    process.env.MINECRAFT_HOST = "127.0.0.1";
    process.env.MINECRAFT_PORT = String(mock.port);
    const status = await pingServer();
    console.log("[1] Server online →", JSON.stringify(status));
    assert(status.online === true, "online");
    assert(status.name === "TOMODAKI SERVER", "name");
    assert(status.version === "1.21.2", "version");
    assert(status.protocol === 766, "protocol");
    assert(status.gamemode === "Survival", "gamemode");
    assert(status.players.online === 8, "online players");
    assert(status.players.max === 20, "max players");
    assert(status.ping !== null && status.ping >= 0, "ping non-negative");
    mock.close();
    // 2) Offline (port tertutup) → tidak throw, format konsisten
    process.env.MINECRAFT_PORT = "1";
    const offline = await pingServer();
    console.log("[2] Server offline →", JSON.stringify(offline));
    assert(offline.online === false, "offline");
    assert(offline.players.online === 0, "offline players 0");
    assert(offline.ping === null, "offline ping null");
    assert(typeof offline.lastCheckedAt === "string", "lastCheckedAt");
    // restore env
    if (ORIG_HOST === undefined)
        delete process.env.MINECRAFT_HOST;
    else
        process.env.MINECRAFT_HOST = ORIG_HOST;
    if (ORIG_PORT === undefined)
        delete process.env.MINECRAFT_PORT;
    else
        process.env.MINECRAFT_PORT = ORIG_PORT;
    console.log("=== TEST PASSED ===");
}
main().catch((error) => {
    console.error("=== TEST FAILED ===");
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=minecraft-ping-test.js.map