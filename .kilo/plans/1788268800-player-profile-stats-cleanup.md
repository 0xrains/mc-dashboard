# Plan: Backfill + Deploy avatarUuid untuk Player Lama

## Konteks & Akar Masalah

Respons produksi `/api/leaderboards` (mcapi.rains.my.id) TIDAK mengandung `avatarUuid`:
```json
[{"playerId":"cmtiyiyqe0069vbjub3d36gu4","name":"Oxrains","rank":1,"metric":"emerald","value":0}]
```
Ini membuktikan **backend yang berjalan di server adalah kode lama** — `getLeaderboard` di `statsService.js` belum include `avatarUuid`. 

Kode frontend (`LeaderboardPanel.tsx:73`) dan tipe (`LeaderboardEntry.avatarUuid`) sudah benar. Perubahan yang diperlukan: **deploy ulang backend + restart + backfill data**.

## Langkah

### 1. Deploy backend & restart
- Deploy seluruh perubahan backend ke server (terutama `statsService.js`, `playerService.js`, `avatarService.js`, `serializers.js`, `eventService.js`, `schema.prisma` + migrasi).
- Jalankan migrasi: `npx prisma migrate deploy` (produksi).
- Restart proses backend: `pm2 restart tomodaki-backend` (atau nama process).
- Verifikasi: `curl https://mcapi.rains.my.id/api/leaderboards?sort=playtime&limit=1` → tiap entry punya `avatarUuid`.

### 2. Backfill avatar untuk player lama
Setelah backend jalan dengan kode baru, jalankan script backfill sekali:
```bash
cd /path/to/backend
npm run backfill:avatars
```
Script ini mengisi `avatarUuid` untuk semua player yang masih `null` (memakai `getNextAvatarUuid` + `OWNER_AVATAR_UUID` untuk Owner). Idempoten — aman dijalankan ulang.

### 3. Verify
- `curl` endpoint leaderboard → tiap entry punya `avatarUuid` non-null.
- Buka halaman Statistics → avatar player tampil sebagai gambar (bukan inisial gradient).

## Catatan
- Backend sudah memiliki semua kode yang diperlukan; hanya perlu di-deploy + restart.
- Jika ada >12 player non-Owner yang belum punya avatar, beberapa akan mendapat default (`c06f89...`) — sesuai desain pool.