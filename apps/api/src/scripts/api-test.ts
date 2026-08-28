import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../app.js";
import { prisma } from "../lib/prisma.js";
import { loadEnv } from "../lib/loadEnv.js";

loadEnv();

const XUIDS = ["api-test-a", "api-test-b", "api-test-c"];
const NAMES = ["Rains", "Steve", "Alex"];

function assert(condition: boolean, label: string): void {
  if (!condition) throw new Error(`Assertion gagal: ${label}`);
}

async function seed(): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    const xuid = XUIDS[i]!;
    const name = NAMES[i]!;
    const player = await prisma.player.create({
      data: {
        xuid,
        name,
        online: i === 0,
        currentDimension: i === 0 ? "overworld" : i === 1 ? "nether" : "the_end",
        firstJoinedAt: new Date(Date.now() - (i + 1) * 86400000),
        lastSeenAt: new Date(Date.now() - i * 3600000),
        stats: {
          create: {
            playtimeSeconds: (i + 1) * 3600,
            deaths: (i + 1) * 10,
            playerKills: (i + 1) * 2,
            mobKills: (i + 1) * 100,
            joins: (i + 1) * 5,
          },
        },
      },
    });
    ids.push(player.id);
    await prisma.playerEvent.create({
      data: {
        playerId: player.id,
        type: "join",
        dimension: "overworld",
        metadata: null,
      },
    });
    await prisma.playerEvent.create({
      data: {
        playerId: player.id,
        type: "dimension_change",
        dimension: "nether",
        metadata: JSON.stringify({ from: "overworld", to: "nether" }),
      },
    });
  }
  return ids;
}

async function main(): Promise<void> {
  const startTime = new Date();

  // Bersihkan data test sebelumnya
  await prisma.player.deleteMany({ where: { xuid: { in: XUIDS } } });

  const ids = await seed();
  console.log("=== TOMODAKI Public API Test ===");

  // Tambahkan snapshot (dihapus di akhir berdasarkan startTime)
  for (let i = 0; i < 10; i++) {
    await prisma.serverSnapshot.create({
      data: {
        onlinePlayers: i % 5,
        maxPlayers: 20,
        cpuPercent: 10 + i,
        memoryBytes: BigInt(1000 + i),
        diskBytes: BigInt(2000 + i),
        createdAt: new Date(Date.now() - (10 - i) * 60_000),
      },
    });
  }

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://localhost:${port}`;

  try {
    await runChecks(base, ids);
  } finally {
    server.close();
    await prisma.player.deleteMany({ where: { xuid: { in: XUIDS } } });
    await prisma.serverSnapshot.deleteMany({ where: { createdAt: { gte: startTime } } });
  }

  console.log("=== TEST PASSED ===");
}

async function runChecks(base: string, ids: string[]): Promise<void> {

  // 1. Server combined
  const serverRes = await fetch(`${base}/api/server`);
  const serverData = (await serverRes.json()) as {
    status: { online: boolean };
    resources: { state: string };
  };
  assert(serverRes.status === 200, "GET /api/server 200");
  assert("status" in serverData && "resources" in serverData, "server gabungan status+resources");
  assert(typeof serverData.status.online === "boolean", "status.online boolean");
  console.log("[1] GET /api/server → status + resources ✓");

  // 2. Status
  const statusRes = await fetch(`${base}/api/server/status`);
  const statusData = (await statusRes.json()) as { online: boolean };
  assert(statusRes.status === 200 && typeof statusData.online === "boolean", "status ok");
  console.log("[2] GET /api/server/status →", statusData.online, "✓");

  // 3. History valid + invalid
  const histRes = await fetch(`${base}/api/server/history?period=24h`);
  const histData = (await histRes.json()) as unknown[];
  assert(histRes.status === 200 && Array.isArray(histData), "history 24h array");
  const badHist = await fetch(`${base}/api/server/history?period=99h`);
  assert(badHist.status === 400, "period invalid 400");
  console.log("[3] GET /api/server/history 24h →", histData.length, "titik; period invalid → 400 ✓");

  // 4. Players list + search + pagination
  const playersRes = await fetch(`${base}/api/players`);
  const playersData = (await playersRes.json()) as { total: number };
  assert(playersRes.status === 200 && playersData.total === 3, "players total 3");
  const searchRes = await fetch(`${base}/api/players?search=Ra`);
  const searchData = (await searchRes.json()) as { total: number };
  assert(searchData.total === 1, "search 'Ra' → 1");
  const pageRes = await fetch(`${base}/api/players?pageSize=2&page=2`);
  const pageData = (await pageRes.json()) as { items: unknown[]; totalPages: number };
  assert(pageData.items.length === 1 && pageData.totalPages === 2, "pagination page 2");
  console.log("[4] GET /api/players (total 3), search 'Ra'=1, pagination ✓");

  // 5. Online list
  const onlineRes = await fetch(`${base}/api/players/online`);
  const onlineData = (await onlineRes.json()) as Array<{ name: string; xuid: unknown }>;
  assert(onlineData.length === 1 && onlineData[0]?.name === "Rains", "online → Rains");
  assert(onlineData[0]?.xuid === null, "xuid TIDAK diexpose");
  console.log("[5] GET /api/players/online → Rains, xuid null (privasi) ✓");

  // 6. Player profile + stats + activity
  const profileRes = await fetch(`${base}/api/players/${ids[0]}`);
  const profile = (await profileRes.json()) as { name: string; xuid: unknown; stats: { playtimeSeconds: number } | undefined };
  assert(profile.name === "Rains" && profile.xuid === null, "profile Rains, xuid null");
  assert(profile.stats?.playtimeSeconds === 3600, "stats playtime 3600");
  const statsRes = await fetch(`${base}/api/players/${ids[0]}/stats`);
  const statsData = (await statsRes.json()) as { deaths: number };
  assert(statsData.deaths === 10, "stats deaths 10");
  const activityRes = await fetch(`${base}/api/players/${ids[0]}/activity`);
  const activityData = (await activityRes.json()) as unknown[];
  assert(activityRes.status === 200 && activityData.length === 2, "player activity 2 events");
  const unknownRes = await fetch(`${base}/api/players/nonexistent-id`);
  assert(unknownRes.status === 404, "player unknown 404");
  console.log("[6] Player profile/stats/activity + unknown→404 ✓");

  // 7. Activity timeline + filter + cursor
  const actRes = await fetch(`${base}/api/activity`);
  const actData = (await actRes.json()) as { items: Array<{ playerName: string; type: string }>; hasMore: boolean };
  assert(actRes.status === 200 && actData.items.length >= 3, "activity timeline");
  assert(typeof actData.items[0]?.playerName === "string", "playerName ada di item");
  const typeRes = await fetch(`${base}/api/activity?type=join`);
  const typeData = (await typeRes.json()) as { items: Array<{ type: string }> };
  assert(typeData.items.every((e) => e.type === "join"), "filter type=join");
  const playerRes = await fetch(`${base}/api/activity?player=Rains`);
  const playerData = (await playerRes.json()) as { items: Array<{ playerName: string }> };
  assert(playerData.items.every((e) => e.playerName === "Rains"), "filter player=Rains");
  const badAct = await fetch(`${base}/api/activity?limit=abc`);
  assert(badAct.status === 400, "activity invalid limit 400");
  console.log("[7] GET /api/activity (timeline, filter type/player, invalid→400) ✓");

  // 8. Leaderboard (seed: Alex 30 deaths/3h, Steve 20/2h, Rains 10/1h)
  const lbRes = await fetch(`${base}/api/leaderboards?sort=deaths&limit=10`);
  const lbData = (await lbRes.json()) as Array<{ name: string; value: number; rank: number }>;
  assert(lbData.length === 3 && lbData[0]?.name === "Alex" && lbData[0]?.value === 30, "leaderboard deaths Alex 30");
  const lbPlaytime = await fetch(`${base}/api/leaderboards?sort=playtime&limit=2`);
  const lbP = (await lbPlaytime.json()) as Array<{ name: string }>;
  assert(lbP.length === 2 && lbP[0]?.name === "Alex", "leaderboard playtime limit 2 (Alex, Steve)");
  const lbBad = await fetch(`${base}/api/leaderboards?sort=oops`);
  assert(lbBad.status === 400, "leaderboard sort invalid 400");
  console.log("[8] GET /api/leaderboards (sort, limit, whitelist→400) ✓");
}

main()
  .catch((error: unknown) => {
    console.error("=== TEST FAILED ===");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

