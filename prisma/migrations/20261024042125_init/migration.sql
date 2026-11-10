-- CreateEnum
CREATE TYPE "TipoEspaco" AS ENUM ('BIBLIOTECA', 'CAFETERIA', 'COWORKING');

-- CreateEnum
CREATE TYPE "NivelSilencio" AS ENUM ('SILENCIOSO', 'MODERADO', 'MOVIMENTADO');

-- CreateEnum
CREATE TYPE "StatusReserva" AS ENUM ('ATIVA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "PercepcaoLotacao" AS ENUM ('VAZIO', 'MODERADO', 'LOTADO');

-- CreateTable
CREATE TABLE "espacos" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" "TipoEspaco" NOT NULL,
    "endereco" TEXT NOT NULL,
    "descricao" TEXT,
    "capacidadeTotal" INTEGER NOT NULL,
    "temTomadas" BOOLEAN NOT NULL DEFAULT true,
    "wifiRapido" BOOLEAN NOT NULL DEFAULT true,
    "nivelSilencioPadrao" "NivelSilencio" NOT NULL DEFAULT 'SILENCIOSO',
    "consumoMinimo" BOOLEAN NOT NULL DEFAULT false,
    "valorConsumoMinimo" DOUBLE PRECISION,
    "horarioFuncionamento" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "espacos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservas" (
    "id" SERIAL NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "nomeUsuario" TEXT NOT NULL,
    "emailUsuario" TEXT NOT NULL,
    "identificadorAssento" TEXT NOT NULL,
    "duracaoHoras" INTEGER NOT NULL,
    "status" "StatusReserva" NOT NULL DEFAULT 'ATIVA',
    "dataHoraInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataHoraFimPrevista" TIMESTAMP(3) NOT NULL,
    "dataHoraCheckIn" TIMESTAMP(3),
    "dataHoraCheckOut" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacoes_crowdsourcing" (
    "id" SERIAL NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "autor" TEXT NOT NULL DEFAULT 'Estudante Anônimo',
    "nivelBarulhoReportado" "NivelSilencio" NOT NULL,
    "percepcaoLotacao" "PercepcaoLotacao" NOT NULL,
    "tomadasDisponiveis" BOOLEAN NOT NULL DEFAULT true,
    "comentario" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacoes_crowdsourcing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reservas_espacoId_status_idx" ON "reservas"("espacoId", "status");

-- CreateIndex
CREATE INDEX "avaliacoes_crowdsourcing_espacoId_criadoEm_idx" ON "avaliacoes_crowdsourcing"("espacoId", "criadoEm");

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avaliacoes_crowdsourcing" ADD CONSTRAINT "avaliacoes_crowdsourcing_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
