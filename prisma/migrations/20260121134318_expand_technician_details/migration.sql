-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Technician" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "auvoId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Ativo',
    "street" TEXT,
    "number" TEXT,
    "district" TEXT,
    "zipCode" TEXT,
    "city" TEXT,
    "state" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Technician" ("auvoId", "id", "name") SELECT "auvoId", "id", "name" FROM "Technician";
DROP TABLE "Technician";
ALTER TABLE "new_Technician" RENAME TO "Technician";
CREATE UNIQUE INDEX "Technician_auvoId_key" ON "Technician"("auvoId");
CREATE UNIQUE INDEX "Technician_email_key" ON "Technician"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
