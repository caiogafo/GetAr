-- CreateTable
CREATE TABLE "PmocRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "cep" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "complement" TEXT,
    "neighborhood" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "contractDuration" TEXT NOT NULL,
    "maintenanceType" TEXT NOT NULL,
    "observations" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PmocRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PmocRequestEquipment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "pmocRequestId" TEXT NOT NULL,
    CONSTRAINT "PmocRequestEquipment_pmocRequestId_fkey" FOREIGN KEY ("pmocRequestId") REFERENCES "PmocRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PmocRequestPhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "url" TEXT NOT NULL,
    "pmocRequestId" TEXT NOT NULL,
    CONSTRAINT "PmocRequestPhoto_pmocRequestId_fkey" FOREIGN KEY ("pmocRequestId") REFERENCES "PmocRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
