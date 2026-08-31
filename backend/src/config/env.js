import { z } from "zod";
import { loadEnv } from "../lib/loadEnv.js";
// ---------------------------------------------------------------------------
// Validasi environment saat startup — gagal cepat jika .env tidak lengkap.
// ---------------------------------------------------------------------------
const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
    CORS_ORIGIN: z.string().default("http://localhost:5173"),
    // Pterodactyl (opsional — dashboard tetap jalan tanpa dikonfigurasi)
    PTERODACTYL_URL: z.string().optional(),
    PTERODACTYL_API_KEY: z.string().optional(),
    PTERODACTYL_SERVER_ID: z.string().optional(),
    // Interval polling resource server (ms)
    SERVER_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
    // Interval polling status Minecraft ping (ms)
    MINECRAFT_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
    // Minecraft Bedrock ping
    MINECRAFT_HOST: z.string().optional(),
    MINECRAFT_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    // Simpan detail event mob_kill ("true"/"false"); statistik tetap bertambah
    STORE_MOB_KILL_EVENTS: z.enum(["true", "false"]).optional(),
    // Secret autentikasi event collector (endpoint /api/minecraft/events)
    MINECRAFT_EVENT_SECRET: z.string().optional(),
    // Rate limit endpoint event (request per menit per IP)
    EVENT_RATE_LIMIT: z.coerce.number().int().positive().default(300),
    // Rate limit public API (request per menit per IP)
    PUBLIC_RATE_LIMIT: z.coerce.number().int().positive().default(300),
    // Jumlah proxy di depan (untuk IP detection di belakang reverse proxy)
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
});
// Muat .env dari root monorepo sebelum membaca process.env
loadEnv();
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error("[env] Validasi environment GAGAL:");
    console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
    throw new Error("Environment validation failed — periksa file .env / .env.example");
}
export const env = parsed.data;
/** Daftar origin CORS yang diizinkan (dipisahkan koma di .env). */
export function getCorsOrigins() {
    return env.CORS_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0);
}
//# sourceMappingURL=env.js.map