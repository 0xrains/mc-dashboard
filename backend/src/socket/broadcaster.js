import { getIOOrNull } from "./index.js";
/**
 * Emit yang aman — no-op jika Socket.IO belum diinisialisasi
 * (mis. ketika service dipanggil dari test / sebelum startup).
 */
function safeEmit(event, data) {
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
    emit(event, data) {
        safeEmit(event, data);
    },
    serverStatus(data) {
        safeEmit("server:status", data);
    },
    serverResources(data) {
        safeEmit("server:resources", data);
    },
    playerJoin(data) {
        safeEmit("player:join", data);
    },
    playerLeave(data) {
        safeEmit("player:leave", data);
    },
    playerEvent(data) {
        safeEmit("player:event", data);
    },
    playerDimension(data) {
        safeEmit("player:dimension", data);
    },
    playersUpdate(data) {
        safeEmit("players:update", data);
    },
};
//# sourceMappingURL=broadcaster.js.map