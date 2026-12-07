-- CreateEnum
CREATE TYPE "StatusConta" AS ENUM ('ATIVA', 'SUSPENSA', 'BANIDA');

-- CreateEnum
CREATE TYPE "VisibilidadePresenca" AS ENUM ('NINGUEM', 'AMIGOS', 'PUBLICO');

-- CreateEnum
CREATE TYPE "TipoReacaoAviso" AS ENUM ('LIKE', 'DISLIKE');

-- CreateEnum
CREATE TYPE "StatusAmizade" AS ENUM ('PENDENTE', 'ACEITA', 'RECUSADA');

-- CreateEnum
CREATE TYPE "AcaoModeracao" AS ENUM ('SUSPENSAO', 'BANIMENTO', 'REATIVACAO');

-- CreateEnum
CREATE TYPE "TipoNotificacao" AS ENUM ('AMIZADE_SOLICITACAO', 'AMIZADE_ACEITA', 'NOVO_SEGUIDOR', 'CURTIDA_PERFIL', 'REACAO_AVISO', 'COMUNICADO_ESPACO', 'MODERACAO_CONTA');

-- AlterTable
ALTER TABLE "espacos" ADD COLUMN     "avatarPosX" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "avatarPosY" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "avatarZoom" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "bannerPosX" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "bannerPosY" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "bannerUrl" TEXT,
ADD COLUMN     "bannerZoom" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "regrasLocal" TEXT;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "avatarPosX" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "avatarPosY" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "avatarZoom" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "bannerPosX" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "bannerPosY" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "bannerUrl" TEXT,
ADD COLUMN     "bannerZoom" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "bio" TEXT,
ADD COLUMN     "motivoPunicao" TEXT,
ADD COLUMN     "punidoEm" TIMESTAMP(3),
ADD COLUMN     "punidoPorId" INTEGER,
ADD COLUMN     "statusConta" "StatusConta" NOT NULL DEFAULT 'ATIVA',
ADD COLUMN     "suspensoAte" TIMESTAMP(3),
ADD COLUMN     "tagsEstudo" TEXT,
ADD COLUMN     "username" TEXT,
ADD COLUMN     "visibilidadePresenca" "VisibilidadePresenca" NOT NULL DEFAULT 'NINGUEM';

-- CreateTable
CREATE TABLE "curtidas_avaliacoes" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "avaliacaoId" INTEGER NOT NULL,
    "tipo" "TipoReacaoAviso" NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curtidas_avaliacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curtidas_perfis_usuarios" (
    "id" SERIAL NOT NULL,
    "autorId" INTEGER NOT NULL,
    "alvoUsuarioId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curtidas_perfis_usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curtidas_espacos" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curtidas_espacos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguidores_usuarios" (
    "id" SERIAL NOT NULL,
    "seguidorId" INTEGER NOT NULL,
    "seguidoId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seguidores_usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguidores_espacos" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seguidores_espacos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "amizades" (
    "id" SERIAL NOT NULL,
    "solicitanteId" INTEGER NOT NULL,
    "destinatarioId" INTEGER NOT NULL,
    "status" "StatusAmizade" NOT NULL DEFAULT 'PENDENTE',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amizades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comunicados_espacos" (
    "id" SERIAL NOT NULL,
    "espacoId" INTEGER NOT NULL,
    "autorId" INTEGER,
    "titulo" TEXT NOT NULL,
    "conteudo" TEXT NOT NULL,
    "fixado" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comunicados_espacos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacoes" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tipo" "TipoNotificacao" NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "referenciaTipo" TEXT,
    "referenciaId" INTEGER,
    "lida" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_moderacao" (
    "id" SERIAL NOT NULL,
    "usuarioAlvoId" INTEGER NOT NULL,
    "adminId" INTEGER,
    "acao" "AcaoModeracao" NOT NULL,
    "motivo" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_moderacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "curtidas_avaliacoes_avaliacaoId_idx" ON "curtidas_avaliacoes"("avaliacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "curtidas_avaliacoes_usuarioId_avaliacaoId_key" ON "curtidas_avaliacoes"("usuarioId", "avaliacaoId");

-- CreateIndex
CREATE INDEX "curtidas_perfis_usuarios_alvoUsuarioId_idx" ON "curtidas_perfis_usuarios"("alvoUsuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "curtidas_perfis_usuarios_autorId_alvoUsuarioId_key" ON "curtidas_perfis_usuarios"("autorId", "alvoUsuarioId");

-- CreateIndex
CREATE INDEX "curtidas_espacos_espacoId_idx" ON "curtidas_espacos"("espacoId");

-- CreateIndex
CREATE UNIQUE INDEX "curtidas_espacos_usuarioId_espacoId_key" ON "curtidas_espacos"("usuarioId", "espacoId");

-- CreateIndex
CREATE INDEX "seguidores_usuarios_seguidoId_idx" ON "seguidores_usuarios"("seguidoId");

-- CreateIndex
CREATE UNIQUE INDEX "seguidores_usuarios_seguidorId_seguidoId_key" ON "seguidores_usuarios"("seguidorId", "seguidoId");

-- CreateIndex
CREATE INDEX "seguidores_espacos_espacoId_idx" ON "seguidores_espacos"("espacoId");

-- CreateIndex
CREATE UNIQUE INDEX "seguidores_espacos_usuarioId_espacoId_key" ON "seguidores_espacos"("usuarioId", "espacoId");

-- CreateIndex
CREATE INDEX "amizades_destinatarioId_status_idx" ON "amizades"("destinatarioId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "amizades_solicitanteId_destinatarioId_key" ON "amizades"("solicitanteId", "destinatarioId");

-- CreateIndex
CREATE INDEX "comunicados_espacos_espacoId_criadoEm_idx" ON "comunicados_espacos"("espacoId", "criadoEm");

-- CreateIndex
CREATE INDEX "notificacoes_usuarioId_lida_criadoEm_idx" ON "notificacoes"("usuarioId", "lida", "criadoEm");

-- CreateIndex
CREATE INDEX "registros_moderacao_usuarioAlvoId_criadoEm_idx" ON "registros_moderacao"("usuarioAlvoId", "criadoEm");

-- CreateIndex
CREATE INDEX "avaliacoes_crowdsourcing_usuarioId_idx" ON "avaliacoes_crowdsourcing"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_username_key" ON "usuarios"("username");

-- AddForeignKey
ALTER TABLE "curtidas_avaliacoes" ADD CONSTRAINT "curtidas_avaliacoes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curtidas_avaliacoes" ADD CONSTRAINT "curtidas_avaliacoes_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "avaliacoes_crowdsourcing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curtidas_perfis_usuarios" ADD CONSTRAINT "curtidas_perfis_usuarios_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curtidas_perfis_usuarios" ADD CONSTRAINT "curtidas_perfis_usuarios_alvoUsuarioId_fkey" FOREIGN KEY ("alvoUsuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curtidas_espacos" ADD CONSTRAINT "curtidas_espacos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curtidas_espacos" ADD CONSTRAINT "curtidas_espacos_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguidores_usuarios" ADD CONSTRAINT "seguidores_usuarios_seguidorId_fkey" FOREIGN KEY ("seguidorId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguidores_usuarios" ADD CONSTRAINT "seguidores_usuarios_seguidoId_fkey" FOREIGN KEY ("seguidoId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguidores_espacos" ADD CONSTRAINT "seguidores_espacos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguidores_espacos" ADD CONSTRAINT "seguidores_espacos_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amizades" ADD CONSTRAINT "amizades_solicitanteId_fkey" FOREIGN KEY ("solicitanteId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amizades" ADD CONSTRAINT "amizades_destinatarioId_fkey" FOREIGN KEY ("destinatarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comunicados_espacos" ADD CONSTRAINT "comunicados_espacos_espacoId_fkey" FOREIGN KEY ("espacoId") REFERENCES "espacos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comunicados_espacos" ADD CONSTRAINT "comunicados_espacos_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_moderacao" ADD CONSTRAINT "registros_moderacao_usuarioAlvoId_fkey" FOREIGN KEY ("usuarioAlvoId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_moderacao" ADD CONSTRAINT "registros_moderacao_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

