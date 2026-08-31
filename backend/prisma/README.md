# prisma/

Folder Prisma untuk TOMODAKI SERVER Dashboard.

Isi:

- `schema.prisma` — skema database (SQLite; siap dimigrasikan ke PostgreSQL)
- `migrations/` — migration history (Prisma Migrate)
- `dev.db` — database SQLite lokal (dibuat otomatis, jangan di-commit)

## Perintah (dijalankan dari root monorepo)

```bash
npm run prisma:migrate        # buat & jalankan migration (development)
npm run prisma:generate       # regenerate Prisma Client
npm run prisma:studio         # buka Prisma Studio (visualisasi data)
npm run db:test               # jalankan script uji CRUD (src/scripts/db-test.ts)
```

Untuk migration baru:

```bash
npm run prisma:migrate -- --name <nama_migration>
```
