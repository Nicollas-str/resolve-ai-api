-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SOLICITANTE', 'GESTOR');

-- CreateEnum
CREATE TYPE "OccurrenceStatus" AS ENUM ('analise_pendente', 'em_analise', 'em_atendimento', 'concluido', 'cancelado');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('baixa', 'media', 'alta', 'critica');

-- CreateEnum
CREATE TYPE "HistoryEventType" AS ENUM ('occurrence_created', 'status_changed', 'priority_changed', 'assignee_assigned', 'assignee_changed', 'solution_updated', 'comment_added', 'evaluated');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'SOLICITANTE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Occurrence" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "photoDataUrl" TEXT,
    "priority" "Priority",
    "status" "OccurrenceStatus" NOT NULL DEFAULT 'analise_pendente',
    "createdById" INTEGER NOT NULL,
    "responsableId" INTEGER,
    "solutionApplied" TEXT,
    "evaluated" BOOLEAN NOT NULL DEFAULT false,
    "rating" SMALLINT,
    "evaluationComment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Occurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoryEvent" (
    "id" SERIAL NOT NULL,
    "occurrenceId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "type" "HistoryEventType" NOT NULL,
    "timestamp" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "authorNameSnapshot" VARCHAR(100) NOT NULL,
    "authorRoleSnapshot" "UserRole" NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "previousResponsibleId" INTEGER,
    "newResponsibleId" INTEGER,
    "previousResponsibleNameSnapshot" VARCHAR(100),
    "newResponsibleNameSnapshot" VARCHAR(100),

    CONSTRAINT "HistoryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Occurrence_createdById_createdAt_idx" ON "Occurrence"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "Occurrence_status_createdAt_idx" ON "Occurrence"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Occurrence_responsableId_idx" ON "Occurrence"("responsableId");

-- CreateIndex
CREATE INDEX "Occurrence_category_status_idx" ON "Occurrence"("category", "status");

-- CreateIndex
CREATE INDEX "Occurrence_priority_idx" ON "Occurrence"("priority");

-- CreateIndex
CREATE INDEX "HistoryEvent_occurrenceId_timestamp_id_idx" ON "HistoryEvent"("occurrenceId", "timestamp", "id");

-- CreateIndex
CREATE INDEX "HistoryEvent_authorId_idx" ON "HistoryEvent"("authorId");

-- AddForeignKey
ALTER TABLE "Occurrence" ADD CONSTRAINT "Occurrence_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occurrence" ADD CONSTRAINT "Occurrence_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryEvent" ADD CONSTRAINT "HistoryEvent_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "Occurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryEvent" ADD CONSTRAINT "HistoryEvent_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryEvent" ADD CONSTRAINT "HistoryEvent_previousResponsibleId_fkey" FOREIGN KEY ("previousResponsibleId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryEvent" ADD CONSTRAINT "HistoryEvent_newResponsibleId_fkey" FOREIGN KEY ("newResponsibleId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =========================================
-- CHECK CONSTRAINTS: INTEGRIDADE DOS DADOS
-- =========================================

-- IDs sempre positivos
ALTER TABLE "User"
ADD CONSTRAINT "User_id_positive_check"
CHECK ("id" > 0);

ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_id_positive_check"
CHECK ("id" > 0);

ALTER TABLE "HistoryEvent"
ADD CONSTRAINT "HistoryEvent_id_positive_check"
CHECK ("id" > 0);


-- Nome e e-mail normalizados
ALTER TABLE "User"
ADD CONSTRAINT "User_name_length_check"
CHECK (char_length(btrim("name")) BETWEEN 3 AND 100);

ALTER TABLE "User"
ADD CONSTRAINT "User_email_normalized_check"
CHECK (
  char_length("email") > 0
  AND "email" = lower(btrim("email"))
);


-- Categorias permitidas
ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_category_check"
CHECK (
  "category" IN (
    'manutencao',
    'limpeza',
    'seguranca',
    'infraestrutura',
    'hidraulica',
    'eletrica',
    'outros'
  )
);


-- Campos obrigatórios da ocorrência
ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_title_length_check"
CHECK (char_length(btrim("title")) BETWEEN 5 AND 200);

ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_description_length_check"
CHECK (char_length(btrim("description")) BETWEEN 10 AND 2000);

ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_location_check"
CHECK (char_length(btrim("location")) > 0);


-- Consistência da avaliação
ALTER TABLE "Occurrence"
ADD CONSTRAINT "Occurrence_evaluation_check"
CHECK (
  ("evaluated" = false AND "rating" IS NULL)
  OR
  (
    "evaluated" = true
    AND "rating" IS NOT NULL
    AND "rating" BETWEEN 1 AND 5
  )
);