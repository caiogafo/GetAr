/*
  Warnings:

  - You are about to drop the column `latitude` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `longitude` on the `User` table. All the data in the column will be lost.

*/
-- CreateTable
CREATE TABLE "ServiceOffer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "value" REAL NOT NULL,
    "comment" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Pendente',
    "technicianId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    CONSTRAINT "ServiceOffer_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ServiceOffer_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ServicePhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "url" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    CONSTRAINT "ServicePhoto_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Rating" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "tags" TEXT,
    "serviceId" TEXT NOT NULL,
    CONSTRAINT "Rating_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LegacyService" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'Iniciado',
    "value" REAL NOT NULL DEFAULT 0.0,
    "type" TEXT NOT NULL DEFAULT 'Manutenção',
    "clientId" TEXT NOT NULL,
    "technicianId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LegacyService_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LegacyService_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "Technician" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Service" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'Aguardando Orçamentos',
    "type" TEXT NOT NULL,
    "description" TEXT,
    "value" REAL NOT NULL DEFAULT 0.0,
    "scheduledDate" TEXT,
    "period" TEXT,
    "startTime" TEXT,
    "biometricCheckIn" BOOLEAN NOT NULL DEFAULT false,
    "biometricCheckOut" BOOLEAN NOT NULL DEFAULT false,
    "checkInAt" DATETIME,
    "checkOutAt" DATETIME,
    "clientId" TEXT NOT NULL,
    "technicianId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Service_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Service" ("clientId", "createdAt", "id", "status", "technicianId", "type", "value") SELECT "clientId", "createdAt", "id", "status", "technicianId", "type", "value" FROM "Service";
DROP TABLE "Service";
ALTER TABLE "new_Service" RENAME TO "Service";
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "role" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "birthDate" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "altPhone" TEXT,
    "photo" TEXT,
    "verificationToken" TEXT,
    "password" TEXT NOT NULL,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cep" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "complement" TEXT,
    "neighborhood" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "addressNickname" TEXT
);
INSERT INTO "new_User" ("address", "addressNickname", "altPhone", "birthDate", "cep", "city", "complement", "createdAt", "document", "email", "id", "isVerified", "name", "neighborhood", "number", "password", "phone", "photo", "role", "state", "verificationToken") SELECT "address", "addressNickname", "altPhone", "birthDate", "cep", "city", "complement", "createdAt", "document", "email", "id", "isVerified", "name", "neighborhood", "number", "password", "phone", "photo", "role", "state", "verificationToken" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_document_key" ON "User"("document");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Rating_serviceId_key" ON "Rating"("serviceId");
