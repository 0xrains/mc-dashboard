import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/app-error.js";

interface RateLimiterOptions {
  windowMs: number;
  max: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

// Sliding window sederhana berbasis IP (in-memory).
const buckets = new Map<string, Bucket>();

// Bersihkan bucket kedaluwarsa agar memori tidak membengkak
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 60_000).unref();

/**
 * Rate limiter sederhana — menolak request melebihi `max` dalam `windowMs`.
 */
export function createRateLimiter({ windowMs, max }: RateLimiterOptions) {
  return function rateLimiter(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): void {
    const key = String(req.ip ?? "unknown");
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          "Terlalu banyak request — coba lagi nanti",
        ),
      );
      return;
    }

    next();
  };
}