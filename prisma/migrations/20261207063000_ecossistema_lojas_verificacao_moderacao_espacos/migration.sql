-- CreateEnum
CREATE TYPE "StatusVerificacao" AS ENUM ('PENDENTE', 'APROVADO', 'REJEITADO');

-- CreateEnum
CREATE TYPE "StatusEspaco" AS ENUM ('PENDENTE_VERIFICACAO', 'ATIVO', 'SUSPENSO', 'BANIDO');

-- AlterEnum
ALTER TYPE "PapelUsuario" ADD VALUE 'DONO';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TipoNotificacao" ADD VALUE 'VERIFICACAO_CONTA';
ALTER TYPE "TipoNotificacao" ADD VALUE 'MODERACAO_ESPACO';

-- AlterTable
ALTER TABLE "espacos" ADD COLUMN     "donoId" INTEGER,
ADD COLUMN     "emailContato" TEXT,
ADD COLUMN     "motivoPunicao" TEXT,
ADD COLUMN     "punidoEm" TIMESTAMP(3),
ADD COLUMN     "punidoPorId" INTEGER,
ADD COLUMN     "statusModeracao" "StatusEspaco" NOT NULL DEFAULT 'ATIVO',
ADD COLUMN     "suspensoAte" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "emailContato" TEXT,
ADD COLUMN     "motivoRejeicao" TEXT,
ADD COLUMN     "statusVerificacao" "StatusVerificacao" NOT NULL DEFAULT 'APROVADO',
ADD COLUMN     "verificadoEm" TIMESTAMP(3),
ADD COLUMN     "verificadoPorId" INTEGER;

-- CreateTable
CREATE TABLE "registros_moderacao_espacos" (
    "id" SERIAL NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "adminId" INTEGER,
    "acao" "AcaoModeracao" NOT NULL,
    "motivo" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_moderacao_espacos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "registros_moderacao_espacos_espacoId_criadoEm_idx" ON "registros_moderacao_espacos"("espacoId", "criadoEm");

-- CreateIndex
CREATE INDEX "espacos_donoId_idx" ON "espacos"("donoId");

-- CreateIndex
CREATE INDEX "espacos_statusModeracao_idx" ON "espacos"("statusModeracao");

-- AddForeignKey
ALTER TABLE "espacos" ADD CONSTRAINT "espacos_donoId_fkey" FOREIGN KEY ("donoId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_moderacao_espacos" ADD CONSTRAINT "registros_moderacao_espacos_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_moderacao_espacos" ADD CONSTRAINT "registros_moderacao_espacos_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
