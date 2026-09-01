-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Player" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "xuid" TEXT,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'Member',
    "firstJoinedAt" DATETIME,
    "lastSeenAt" DATETIME,
    "online" BOOLEAN NOT NULL DEFAULT false,
    "currentDimension" TEXT NOT NULL DEFAULT 'unknown',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Player" ("createdAt", "currentDimension", "firstJoinedAt", "id", "lastSeenAt", "name", "online", "updatedAt", "xuid") SELECT "createdAt", "currentDimension", "firstJoinedAt", "id", "lastSeenAt", "name", "online", "updatedAt", "xuid" FROM "Player";
DROP TABLE "Player";
ALTER TABLE "new_Player" RENAME TO "Player";
CREATE UNIQUE INDEX "Player_xuid_key" ON "Player"("xuid");
CREATE INDEX "Player_name_idx" ON "Player"("name");
CREATE TABLE "new_PlayerStats" (
    "playerId" TEXT NOT NULL PRIMARY KEY,
    "playtimeSeconds" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,
    "playerKills" INTEGER NOT NULL DEFAULT 0,
    "mobKills" INTEGER NOT NULL DEFAULT 0,
    "joins" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 0,
    "xpProgress" INTEGER NOT NULL DEFAULT 0,
    "rawIron" INTEGER NOT NULL DEFAULT 0,
    "rawGold" INTEGER NOT NULL DEFAULT 0,
    "diamond" INTEGER NOT NULL DEFAULT 0,
    "emerald" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PlayerStats_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PlayerStats" ("deaths", "joins", "mobKills", "playerId", "playerKills", "playtimeSeconds") SELECT "deaths", "joins", "mobKills", "playerId", "playerKills", "playtimeSeconds" FROM "PlayerStats";
DROP TABLE "PlayerStats";
ALTER TABLE "new_PlayerStats" RENAME TO "PlayerStats";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
