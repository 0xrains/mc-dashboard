import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { broadcaster } from "../socket/broadcaster.js";
import { SOCKET_EVENTS } from "../socket/events.js";
import type { SocketEventName, SocketEventPayload } from "../socket/events.js";

const devEventSchema = z.object({
  event: z.enum(SOCKET_EVENTS),
  data: z.unknown().default({}),
});

/**
 * POST /api/dev/events — endpoint DEVELOPMENT untuk mensimulasikan
 * event realtime (hanya aktif ketika NODE_ENV=development).
 */
export function postDevEvent(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const parsed = devEventSchema.safeParse(req.body);

  if (!parsed.success) {
    next(
      new AppError(
        400,
        "VALIDATION_ERROR",
        `Payload tidak valid. event harus salah satu dari: ${SOCKET_EVENTS.join(", ")}`,
      ),
    );
    return;
  }

  const { event, data } = parsed.data;

  broadcaster.emit(
    event as SocketEventName,
    data as SocketEventPayload<SocketEventName>,
  );

  res.json({ ok: true, event, broadcasted: true });
}