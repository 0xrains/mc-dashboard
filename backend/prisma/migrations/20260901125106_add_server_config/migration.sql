-- CreateTable
CREATE TABLE "ServerConfig" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "gamemode" TEXT,
    "difficulty" TEXT,
    "allowCheats" BOOLEAN,
    "version" TEXT,
    "updatedAt" DATETIME NOT NULL
);
