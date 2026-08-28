import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { Server as SocketIOServer } from "socket.io";
import { getCorsOrigins } from "../config/env.js";
import { logger } from "../utils/logger.js";

let io: SocketIOServer | null = null;

/**
 * Inisialisasi Socket.IO pada HTTP server.
 * Harus dipanggil sekali saat startup aplikasi.
 */
export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new Server(httpServer, {
    cors: {
      origin: getCorsOrigins(),
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    socket.on("disconnect", () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
}

/** Mendapatkan instance Socket.IO (null jika belum diinisialisasi). */
export function getIOOrNull(): SocketIOServer | null {
  return io;
}

/** Mendapatkan instance Socket.IO (throw jika belum diinisialisasi). */
export function getIO(): SocketIOServer {
  if (io === null) {
    throw new Error("Socket.IO belum diinisialisasi. Panggil initSocket() dulu.");
  }
  return io;
}