/*
  Warnings:

  - You are about to drop the column `clientName` on the `Service` table. All the data in the column will be lost.
  - Added the required column `clientId` to the `Service` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "profile" TEXT NOT NULL DEFAULT 'Usuário',
    "status" TEXT NOT NULL DEFAULT 'Ativo',
    "street" TEXT,
    "number" TEXT,
    "district" TEXT,
    "zipCode" TEXT,
    "city" TEXT,
    "state" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Client" ("createdAt", "document", "email", "id", "name", "phone", "status") SELECT "createdAt", "document", "email", "id", "name", "phone", "status" FROM "Client";
DROP TABLE "Client";
ALTER TABLE "new_Client" RENAME TO "Client";
CREATE UNIQUE INDEX "Client_document_key" ON "Client"("document");
CREATE UNIQUE INDEX "Client_email_key" ON "Client"("email");
CREATE TABLE "new_Service" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'Iniciado',
    "value" REAL NOT NULL DEFAULT 0.0,
    "type" TEXT NOT NULL DEFAULT 'Manutenção',
    "clientId" TEXT NOT NULL,
    "technicianId" TEXT,
    "rating_punctuality" INTEGER,
    "rating_presentation" INTEGER,
    "rating_technical" INTEGER,
    "rating_cleanliness" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Service_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Service_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "Technician" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Service" ("id", "rating_cleanliness", "rating_presentation", "rating_punctuality", "rating_technical", "status", "technicianId") SELECT "id", "rating_cleanliness", "rating_presentation", "rating_punctuality", "rating_technical", "status", "technicianId" FROM "Service";
DROP TABLE "Service";
ALTER TABLE "new_Service" RENAME TO "Service";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
