import { createServer } from "node:http";
import { AppError } from "../lib/app-error.js";
import { getServerResources, isPterodactylConfigured, normalizeResources, } from "../services/pterodactylService.js";
// Sample response Pterodactyl (format /utilization)
const UTIL_SAMPLE = {
    object: "stats",
    attributes: {
        state: "running",
        memory: { current: 1825361100, limit: 4294967296 },
        cpu: { current: 18.4, cores: 2 },
        disk: { current: 6764573491, limit: 10737418240 },
        network: { rx_bytes: 1234, tx_bytes: 5678 },
        uptime: 123456,
    },
};
// Sample response Pterodactyl (format /resources)
const RES_SAMPLE = {
    object: "stats",
    attributes: {
        current_state: "running",
        resources: {
            memory_bytes: 1825361100,
            cpu_absolute: 18.4,
            disk_bytes: 6764573491,
            network_rx_bytes: 1,
            network_tx_bytes: 2,
            uptime: 100,
        },
    },
};
function assert(condition, label) {
    if (!condition)
        throw new Error(`Assertion gagal: ${label}`);
}
const ORIG = {
    url: process.env.PTERODACTYL_URL,
    apiKey: process.env.PTERODACTYL_API_KEY,
    serverId: process.env.PTERODACTYL_SERVER_ID,
};
function clearPterodactylEnv() {
    delete process.env.PTERODACTYL_URL;
    delete process.env.PTERODACTYL_API_KEY;
    delete process.env.PTERODACTYL_SERVER_ID;
}
function restorePterodactylEnv() {
    process.env.PTERODACTYL_URL = ORIG.url ?? "";
    process.env.PTERODACTYL_API_KEY = ORIG.apiKey ?? "";
    process.env.PTERODACTYL_SERVER_ID = ORIG.serverId ?? "";
}
async function main() {
    console.log("=== TOMODAKI Pterodactyl Service Test ===");
    // 1) Unit test normalisasi /utilization
    const utilNorm = normalizeResources(UTIL_SAMPLE);
    console.log("[1] Normalisasi /utilization →", JSON.stringify(utilNorm));
    assert(utilNorm.state === "running", "util state");
    assert(utilNorm.memoryBytes === 1825361100, "util memory");
    assert(utilNorm.memoryLimitBytes === 4294967296, "util memoryLimit");
    assert(utilNorm.diskLimitBytes === 10737418240, "util diskLimit");
    assert(utilNorm.uptimeSeconds === 123, "util uptime (ms -> detik)");
    // 2) Unit test normalisasi /resources
    const resNorm = normalizeResources(RES_SAMPLE);
    console.log("[2] Normalisasi /resources →", JSON.stringify(resNorm));
    assert(resNorm.state === "running", "res state");
    assert(resNorm.memoryBytes === 1825361100, "res memory");
    assert(resNorm.cpuPercent === 18.4, "res cpu");
    // 3) Belum dikonfigurasi → error graceful (bukan crash)
    clearPterodactylEnv();
    assert(isPterodactylConfigured() === false, "isConfigured false");
    try {
        await getServerResources();
        console.error("[3] FAIL: seharusnya error");
    }
    catch (error) {
        const ok = error instanceof AppError && error.code === "PTERODACTYL_NOT_CONFIGURED";
        console.log("[3] Tidak dikonfigurasi →", ok ? "OK" : "FAIL");
        assert(ok, "not configured error");
    }
    // 4) Mock server — alur HTTP penuh + verifikasi auth header
    const mock = createServer((req, res) => {
        if (req.headers.authorization !== "Bearer test-key") {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "unauthorized" }));
            return;
        }
        if (req.url?.includes("/utilization")) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(UTIL_SAMPLE));
            return;
        }
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "not found" }));
    });
    await new Promise((resolve) => mock.listen(0, resolve));
    const port = mock.address().port;
    process.env.PTERODACTYL_URL = `http://localhost:${port}`;
    process.env.PTERODACTYL_API_KEY = "test-key";
    process.env.PTERODACTYL_SERVER_ID = "test-server";
    const fetched = await getServerResources();
    console.log("[4] HTTP flow →", JSON.stringify(fetched));
    assert(fetched.state === "running", "http state");
    assert(fetched.memoryBytes === 1825361100, "http memory");
    // 5) Error 500 → retry → error graceful (tanpa crash)
    const mockErr = createServer((_req, res) => {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "internal" }));
    });
    await new Promise((resolve) => mockErr.listen(0, resolve));
    const port2 = mockErr.address().port;
    process.env.PTERODACTYL_URL = `http://localhost:${port2}`;
    try {
        await getServerResources();
        console.error("[5] FAIL: seharusnya error");
    }
    catch (error) {
        const ok = error instanceof AppError;
        console.log("[5] Error 500 ditangani →", ok ? `OK (${error.code})` : "OK (network)");
        assert(ok, "500 handled");
    }
    mock.close();
    mockErr.close();
    restorePterodactylEnv();
    console.log("=== TEST PASSED ===");
}
main().catch((error) => {
    console.error("=== TEST FAILED ===");
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=pterodactyl-test.js.map