/*
  Warnings:

  - You are about to drop the `Course` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the column `rating_cleanliness` on the `Service` table. All the data in the column will be lost.
  - You are about to drop the column `rating_presentation` on the `Service` table. All the data in the column will be lost.
  - You are about to drop the column `rating_punctuality` on the `Service` table. All the data in the column will be lost.
  - You are about to drop the column `rating_technical` on the `Service` table. All the data in the column will be lost.
  - You are about to drop the column `city` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `createdAt` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `district` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `document` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `email` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `number` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `phone` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `state` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `status` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `street` on the `Technician` table. All the data in the column will be lost.
  - You are about to drop the column `zipCode` on the `Technician` table. All the data in the column will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Course";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "PmocContract" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Visita técnica',
    "observation" TEXT,
    "clientId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PmocContract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProposalItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" REAL NOT NULL,
    "pmocId" TEXT NOT NULL,
    CONSTRAINT "ProposalItem_pmocId_fkey" FOREIGN KEY ("pmocId") REFERENCES "PmocContract" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "pmocId" TEXT NOT NULL,
    CONSTRAINT "Equipment_pmocId_fkey" FOREIGN KEY ("pmocId") REFERENCES "PmocContract" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pendente',
    "observation" TEXT,
    "images" TEXT,
    "pmocId" TEXT NOT NULL,
    CONSTRAINT "Appointment_pmocId_fkey" FOREIGN KEY ("pmocId") REFERENCES "PmocContract" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Service" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'Iniciado',
    "value" REAL NOT NULL DEFAULT 0.0,
    "type" TEXT NOT NULL DEFAULT 'Manutenção',
    "clientId" TEXT NOT NULL,
    "technicianId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Service_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Service_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "Technician" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Service" ("clientId", "createdAt", "id", "status", "technicianId", "type", "value") SELECT "clientId", "createdAt", "id", "status", "technicianId", "type", "value" FROM "Service";
DROP TABLE "Service";
ALTER TABLE "new_Service" RENAME TO "Service";
CREATE TABLE "new_Technician" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auvoId" TEXT NOT NULL,
    "name" TEXT NOT NULL
);
INSERT INTO "new_Technician" ("auvoId", "id", "name") SELECT "auvoId", "id", "name" FROM "Technician";
DROP TABLE "Technician";
ALTER TABLE "new_Technician" RENAME TO "Technician";
CREATE UNIQUE INDEX "Technician_auvoId_key" ON "Technician"("auvoId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "PmocContract_orderNumber_key" ON "PmocContract"("orderNumber");
