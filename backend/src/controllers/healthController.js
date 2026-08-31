/**
 * GET /api/health — status dasar aplikasi.
 * Akan diperluas dengan status service (db, pterodactyl, minecraft) pada TASK 49.
 */
export function getHealth(_req, res) {
    res.json({ status: "ok" });
}
//# sourceMappingURL=healthController.js.map