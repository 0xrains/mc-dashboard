import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Memuat `.env` dari root monorepo.
 * Panggil sekali di awal setiap entry point (server / script).
 */
export function loadEnv(): void {
  dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
}