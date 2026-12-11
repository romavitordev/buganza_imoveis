-- CreateEnum
CREATE TYPE "TipoImovel" AS ENUM ('RESIDENCIAL', 'COMERCIAL', 'TERRENO');

-- CreateEnum
CREATE TYPE "SubtipoImovel" AS ENUM ('CASA', 'SOBRADO', 'APARTAMENTO', 'KITNET', 'CHACARA', 'SALA_COMERCIAL', 'LOJA', 'GALPAO', 'TERRENO_URBANO', 'TERRENO_CONDOMINIO');

-- CreateEnum
CREATE TYPE "Transacao" AS ENUM ('VENDA', 'LOCACAO', 'VENDA_LOCACAO');

-- CreateEnum
CREATE TYPE "StatusImovel" AS ENUM ('ATIVO', 'PAUSADO', 'VENDIDO', 'ALUGADO');

-- CreateEnum
CREATE TYPE "TipoEvento" AS ENUM ('VISUALIZACAO', 'CLIQUE_WHATSAPP');

-- CreateEnum
CREATE TYPE "StatusLead" AS ENUM ('NOVO', 'CONTATADO', 'DESCARTADO');

-- CreateEnum
CREATE TYPE "StatusPergunta" AS ENUM ('NOVA', 'RESPONDIDA', 'IGNORADA');

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "totpSecret" TEXT,
    "totpAtivadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Property" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "tipo" "TipoImovel" NOT NULL,
    "transacao" "Transacao" NOT NULL,
    "status" "StatusImovel" NOT NULL DEFAULT 'ATIVO',
    "destaque" BOOLEAN NOT NULL DEFAULT false,
    "cidade" TEXT NOT NULL,
    "bairro" TEXT NOT NULL,
    "enderecoMapa" TEXT,
    "subtipo" "SubtipoImovel",
    "quartos" INTEGER,
    "suites" INTEGER,
    "banheiros" INTEGER,
    "vagas" INTEGER,
    "areaM2" INTEGER,
    "areaTerrenoM2" INTEGER,
    "condominioMensal" DECIMAL(12,2),
    "iptuAnual" DECIMAL(12,2),
    "comodidades" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "precoVenda" DECIMAL(12,2),
    "precoLocacao" DECIMAL(12,2),
    "precoInterno" DECIMAL(12,2),
    "videoUrl" TEXT,
    "videoStorageKey" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyEvent" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "tipo" "TipoEvento" NOT NULL,
    "dispositivo" TEXT,
    "origem" TEXT,
    "dedupeHash" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT,
    "nome" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "mensagem" TEXT,
    "origem" TEXT,
    "status" "StatusLead" NOT NULL DEFAULT 'NOVO',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyPhoto" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "capa" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PropertyPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatPergunta" (
    "id" TEXT NOT NULL,
    "texto" VARCHAR(200) NOT NULL,
    "status" "StatusPergunta" NOT NULL DEFAULT 'NOVA',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatPergunta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatConhecimento" (
    "id" TEXT NOT NULL,
    "titulo" VARCHAR(80) NOT NULL,
    "palavras" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resposta" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatConhecimento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Property_codigo_key" ON "Property"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "Property_slug_key" ON "Property"("slug");

-- CreateIndex
CREATE INDEX "Property_status_destaque_idx" ON "Property"("status", "destaque");

-- CreateIndex
CREATE INDEX "Property_tipo_transacao_cidade_idx" ON "Property"("tipo", "transacao", "cidade");

-- CreateIndex
CREATE INDEX "PropertyEvent_propertyId_tipo_criadoEm_idx" ON "PropertyEvent"("propertyId", "tipo", "criadoEm");

-- CreateIndex
CREATE INDEX "PropertyEvent_dedupeHash_tipo_criadoEm_idx" ON "PropertyEvent"("dedupeHash", "tipo", "criadoEm");

-- CreateIndex
CREATE INDEX "Lead_status_criadoEm_idx" ON "Lead"("status", "criadoEm");

-- CreateIndex
CREATE INDEX "PropertyPhoto_propertyId_ordem_idx" ON "PropertyPhoto"("propertyId", "ordem");

-- CreateIndex
CREATE INDEX "ChatPergunta_status_criadoEm_idx" ON "ChatPergunta"("status", "criadoEm");

-- CreateIndex
CREATE INDEX "ChatConhecimento_ativo_idx" ON "ChatConhecimento"("ativo");

-- AddForeignKey
ALTER TABLE "PropertyEvent" ADD CONSTRAINT "PropertyEvent_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyPhoto" ADD CONSTRAINT "PropertyPhoto_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
