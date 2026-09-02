# Plan: Tampilkan Role & Dimensi di Online Players (OverviewPage)

## Konteks & Temuan

Widget `OnlinePlayers` (frontend/src/components/overview/OnlinePlayers.tsx) saat ini menampilkan:
- Avatar + nama player (baris 1)
- `DimensionChip` (dimensi) di bawah nama (baris 85-87) — **dimensi SUDAH tampil**
- Playtime live + chevron di kanan

Yang belum ada: **badge role**. Endpoint `/api/players/online` TIDAK mengirim `role`:
- `listOnlinePlayers` di `backend/src/services/playerService.js:138-167` hanya select `id, name, currentDimension, lastSeenAt, stats.playtimeSeconds`.
- `toPublicOnlinePlayer` di `backend/src/utils/serializers.js:32-42` tidak menyertakan `role`.
- Tipe `OnlinePlayer` di `frontend/src/types/shared.ts:106-118` tidak punya field `role`.

## Perubahan

### 1. Backend — `backend/src/services/playerService.js`
Di `listOnlinePlayers` (sekitar line 143-149), tambah `role: true` ke objek `select`:
```js
select: {
  id: true,
  name: true,
  role: true,
  currentDimension: true,
  lastSeenAt: true,
  stats: { select: { playtimeSeconds: true } },
},
```

### 2. Backend — `backend/src/utils/serializers.js`
Di `toPublicOnlinePlayer` (line 32-42), tambah field `role` dengan default konsisten dengan `toPublicPlayerProfile`:
```js
export function toPublicOnlinePlayer(player) {
    return {
        id: player.id,
        name: player.name,
        role: player.role ?? "Member",
        xuid: null, // JANGAN expose XUID
        dimension: player.currentDimension,
        joinedAt: player.lastSeenAt?.toISOString() ?? null,
        sessionStartedAt: player.sessionStartedAt ?? null,
        playtimeSeconds: player.stats?.playtimeSeconds ?? 0,
    };
}
```

### 3. Frontend — `frontend/src/types/shared.ts`
Tambah field `role` ke interface `OnlinePlayer` (sekitar line 106-118):
```ts
export interface OnlinePlayer {
  id: string;
  name: string;
  role: string;
  /** XUID internal — JANGAN expose ke public API / frontend. */
  xuid: string | null;
  dimension: MinecraftDimension;
  ...
}
```

### 4. Frontend — `frontend/src/components/overview/OnlinePlayers.tsx`
Import `RoleBadge` dari `../ui/Badge` dan render di baris nama, sejajar dengan nama:
```tsx
<span className="flex min-w-0 items-center gap-2">
  <span className="truncate text-sm font-semibold text-slate-100 transition-colors group-hover:text-grass-300">
    {p.name}
  </span>
  <RoleBadge role={p.role} />
</span>
<span className="mt-1 block">
  <DimensionChip dimension={p.dimension} />
</span>
```
`RoleBadge` sudah menangani role tak dikenal via fallback `ROLE_META`/`DEFAULT_ROLE_META`, jadi `role: string` aman. Dimensi tetap tampil di baris kedua (tidak berubah).

### 5. Dev parity — `frontend/scripts/mock-api.mjs`
Endpoint `/api/players/online` (line 97-103) menambahkan `role` dari data mock:
```js
return json(res, profiles.filter((p) => p.online).map((p) => ({
  id: p.id, name: p.name, role: p.role, xuid: null,
  dimension: p.currentDimension,
  joinedAt: p.sessionStartedAt, sessionStartedAt: p.sessionStartedAt,
  playtimeSeconds: p.stats.playtimeSeconds,
})));
```

## Out of Scope
- Tidak mengubah layout dimensi (sudah tampil).
- Tidak mengubah profil player, RecentActivity, atau halaman lain.
- Tidak ada perubahan schema DB (role sudah ada di Player).
- Tidak ada perubahan companion/behavior-pack.

## Validasi
1. Backend: `node --check src/utils/serializers.js` dan `node --check src/services/playerService.js` (atau jalankan backend bila memungkinkan lalu `GET /api/players/online` → pastikan tiap item punya `role`).
2. Frontend: `npm run build` (tsc + vite) di `frontend/` — memastikan tipe `OnlinePlayer.role` tersinkron.
3. Visual: widget Online Players menunjukkan badge role di samping nama tiap player; dimensi tetap di bawah.

## Risiko / Catatan
- Respons API berubah (menambah field `role`) — backward compatible, tidak merusak konsumen lain.
- Data lama tanpa role (jika ada) akan default "Member" di serializer.
