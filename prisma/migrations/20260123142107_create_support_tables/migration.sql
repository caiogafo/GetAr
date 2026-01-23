-- AlterTable
ALTER TABLE "Settings" ADD COLUMN "privacyPolicy" TEXT DEFAULT 'Texto da Política de Privacidade...';
ALTER TABLE "Settings" ADD COLUMN "termsOfUse" TEXT DEFAULT 'Texto dos Termos de Uso...';

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Aberto',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
