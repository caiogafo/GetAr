-- CreateTable
CREATE TABLE "PmocOffer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "monthlyValue" REAL NOT NULL,
    "comment" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Pendente',
    "technicianId" TEXT NOT NULL,
    "pmocRequestId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PmocOffer_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PmocOffer_pmocRequestId_fkey" FOREIGN KEY ("pmocRequestId") REFERENCES "PmocRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
