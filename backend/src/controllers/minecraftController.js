import { pingServer } from "../services/minecraftPingService.js";
/**
 * GET /api/server/status — status Minecraft Bedrock server.
 * pingServer TIDAK pernah throw (offline → format konsisten).
 */
export async function getServerStatusHandler(_req, res) {
    const status = await pingServer();
    res.json(status);
}
//# sourceMappingURL=minecraftController.js.map