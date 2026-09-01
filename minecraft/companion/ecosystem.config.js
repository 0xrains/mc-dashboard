// ======================================================================
// TOMODAKI Companion â€” PM2 ecosystem config (VPS Minecraft / VPS B)
// ----------------------------------------------------------------------
// Cara pakai:
//   1. Ganti nilai di bawah (terutama BACKEND_URL, EVENT_SECRET, LOG_FILE).
//   2. Jalankan:  pm2 start ecosystem.config.js  &&  pm2 save
//   3. Lihat log: pm2 logs tomodaki-companion
//
// Catatan: nilai di sini menimpa `.env` (environment PM2 lebih diutamakan).
// ======================================================================

module.exports = {
  apps: [
    {
      name: "tomodaki-companion",
      script: "./index.js",
      cwd: __dirname,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      env: {
        NODE_ENV: "production",

        // Backend dashboard (VPS A) â€” HARUS reachable dari VPS B.
        BACKEND_URL: "https://mcapi.rains.my.id/api/minecraft/events",

        // WAJIB sama dengan MINECRAFT_EVENT_SECRET di .env backend (VPS A).
        EVENT_SECRET: "",

        // Mode file: path HOST volume Pterodactyl ke file console BDS.
        //   Pterodactyl container  /home/container/logs/tomodaki-console.log
        //   = host (VPS B)          /var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log
        // Kosongkan untuk mode stdin (pipe BDS stdout).
        LOG_FILE:
          "/var/lib/pterodactyl/volumes/736e8d24-780d-4a65-b08a-880cf665768b/logs/tomodaki-console.log",

        // Retry / backoff saat pengiriman gagal
        RETRY_DELAY_MS: "2000",
        MAX_RETRIES: "5",

        // Interval polling file log (ms)
        POLL_INTERVAL_MS: "1000",

        // Batas antrian event di-memory (buang tertua saat penuh)
        MAX_QUEUE: "2000",

        // Path host ke server.properties Pterodactyl (VPS B). Kosongkan â†’
        // diturunkan otomatis dari folder LOG_FILE.
        // Role player dari permissions.json (host). Kosongkan → diturunkan
        // otomatis dari folder LOG_FILE (.../volumes/<UUID>/permissions.json).
        PERMISSIONS_PATH:
          "/var/lib/pterodactyl/volumes/736e8d24-780d-4a65-b08a-880cf665768b/permissions.json",

        SERVER_PROPERTIES_PATH:
          "/var/lib/pterodactyl/volumes/736e8d24-780d-4a65-b08a-880cf665768b/server.properties",

        // Interval polling & kirim konfigurasi server ke backend (ms)
        SERVER_INFO_POLL_INTERVAL_MS: "30000",
      },
    },
  ],
};