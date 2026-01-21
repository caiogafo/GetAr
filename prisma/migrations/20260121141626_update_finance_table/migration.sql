-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,
    "serviceType" TEXT NOT NULL,
    "orderCode" TEXT NOT NULL,
    "totalAmount" REAL NOT NULL,
    "collectedAmount" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Concluído'
);
