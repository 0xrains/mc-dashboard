type LogLevel = "info" | "warn" | "error";

function write(level: LogLevel, message: string, meta?: unknown): void {
  const timestamp = new Date().toISOString();
  const metaPart = meta === undefined ? "" : ` ${JSON.stringify(meta)}`;
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}${metaPart}`;

  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

/**
 * Logger sederhana dengan format terstruktur.
 * Akan diperluas menjadi structured logging penuh pada PHASE 18 (TASK 48).
 * Secret TIDAK boleh diteruskan ke logger.
 */
export const logger = {
  info: (message: string, meta?: unknown) => write("info", message, meta),
  warn: (message: string, meta?: unknown) => write("warn", message, meta),
  error: (message: string, meta?: unknown) => write("error", message, meta),
};