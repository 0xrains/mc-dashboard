import type { NextFunction, Request, Response } from "express";
import type { ServerHistorySummary, ServerResources } from "@tomodaki/shared";
import { AppError } from "../lib/app-error.js";
import { prisma } from "../lib/prisma.js";
import { getCachedStatus, pingServer } from "../services/minecraftPingService.js";
import {
  getServerResources,
  isPterodactylConfigured,
} from "../services/pterodactylService.js";
import { getLastResources } from "../services/serverMonitor.js";
import { getHistory } from "../services/serverSnapshotService.js";
import { getTodayStats } from "../services/sessionService.js";
import { toPlayerHistoryPoint } from "../utils/serializers.js";

function emptyResources(): ServerResources {
  return {
    state: "unknown",
    cpuPercent: null,
    memoryBytes: null,
    memoryLimitBytes: null,
    diskBytes: null,
    diskLimitBytes: null,
    networkRxBytes: null,
    networkTxBytes: null,
    uptimeSeconds: null,
  };
}

/**
 * GET /api/server/resources — resource server (normalisasi).
 * Jika Pterodactyl belum dikonfigurasi, kembalikan objek kosong (tanpa crash).
 */
export async function getServerResourcesHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isPterodactylConfigured()) {
    res.json(emptyResources());
    return;
  }

  try {
    const resources = await getServerResources();
    res.json(resources);
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/server — gabungan status Minecraft + resource Pterodactyl
// ---------------------------------------------------------------------------

const PERIODS: Record<string, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

export async function getServerHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Gunakan cache jika ada, fallback ke fresh ping (lebih cepat)
    const status = getCachedStatus() ?? (await pingServer());
    const resources =
      getLastResources() ??
      (isPterodactylConfigured() ? await getServerResources() : emptyResources());

    res.json({ status, resources });
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/server/history?period=24h|7d — histori player count (downsample)
// ---------------------------------------------------------------------------

export async function getServerHistoryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const period = req.query.period ?? "24h";

  if (typeof period !== "string" || !(period in PERIODS)) {
    next(new AppError(400, "INVALID_PERIOD", "period harus 24h atau 7d"));
    return;
  }

  try {
    const since = new Date(Date.now() - PERIODS[period]!);
    const snapshots = await getHistory(prisma, since, 500);
    res.json(snapshots.map(toPlayerHistoryPoint));
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/server/summary?period=24h|7d — ringkasan histori + aktivitas hari ini
// ---------------------------------------------------------------------------

export async function getServerSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const period = req.query.period ?? "24h";

  if (typeof period !== "string" || !(period in PERIODS)) {
    next(new AppError(400, "INVALID_PERIOD", "period harus 24h atau 7d"));
    return;
  }

  try {
    const since = new Date(Date.now() - PERIODS[period]!);
    const [points, todayStats] = await Promise.all([
      getHistory(prisma, since, 500),
      getTodayStats(prisma),
    ]);

    const peakPlayers =
      points.length > 0
        ? Math.max(...points.map((p) => p.onlinePlayers))
        : 0;
    const averageOnline =
      points.length > 0
        ? Math.round(
            (points.reduce((sum, p) => sum + p.onlinePlayers, 0) /
              points.length) *
              10,
          ) / 10
        : 0;

    const summary: ServerHistorySummary = {
      period,
      pointCount: points.length,
      peakPlayers,
      averageOnline,
      uniquePlayersToday: todayStats.uniquePlayers,
      playtimeTodaySeconds: todayStats.playtimeSeconds,
    };

    res.json(summary);
  } catch (error) {
    next(error);
  }
}