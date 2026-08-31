import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
/**
 * Memuat `.env` dari folder project backend (`backend/.env`).
 * Panggil sekali di awal setiap entry point (server / script).
 */
export function loadEnv() {
    dotenv.config({ path: path.resolve(__dirname, "../../.env") });
}
//# sourceMappingURL=loadEnv.js.map