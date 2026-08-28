import { getIOOrNull } from "./index.js";
import type {
  SocketEventName,
  SocketEventPayload,
} from "./events.js";

/**
 * Emit yang aman — no-op jika Socket.IO belum diinisialisasi
 * (mis. ketika service dipanggil dari test / sebelum startup).
 */
function safeEmit<E extends SocketEventName>(
  event: E,
  data: SocketEventPayload<E>,
): void {
  const io = getIOOrNull();
  if (io !== null) {
    io.emit(event, data);
  }
}

/**
 * Broadcast helper yang reusable — seluruh aplikasi mengirim event
 * realtime melalui objek ini (controllers/services).
 */
export const broadcaster = {
  /** Emit event apapun (dipakai juga oleh dev endpoint). */
  emit<E extends SocketEventName>(event: E, data: SocketEventPayload<E>): void {
    safeEmit(event, data);
  },

  serverStatus(data: SocketEventPayload<"server:status">): void {
    safeEmit("server:status", data);
  },

  serverResources(data: SocketEventPayload<"server:resources">): void {
    safeEmit("server:resources", data);
  },

  playerJoin(data: SocketEventPayload<"player:join">): void {
    safeEmit("player:join", data);
  },

  playerLeave(data: SocketEventPayload<"player:leave">): void {
    safeEmit("player:leave", data);
  },

  playerEvent(data: SocketEventPayload<"player:event">): void {
    safeEmit("player:event", data);
  },

  playerDimension(data: SocketEventPayload<"player:dimension">): void {
    safeEmit("player:dimension", data);
  },

  playersUpdate(data: SocketEventPayload<"players:update">): void {
    safeEmit("players:update", data);
  },
};