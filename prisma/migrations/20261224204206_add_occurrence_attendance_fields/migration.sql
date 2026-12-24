/*
  Warnings:

  - You are about to alter the column `location` on the `Occurrence` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(200)`.
  - You are about to alter the column `solutionApplied` on the `Occurrence` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(5000)`.
  - You are about to alter the column `evaluationComment` on the `Occurrence` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(1000)`.

*/
-- AlterTable
ALTER TABLE "Occurrence" ADD COLUMN     "finishedAt" TIMESTAMPTZ(3),
ADD COLUMN     "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ALTER COLUMN "location" SET DATA TYPE VARCHAR(200),
ALTER COLUMN "solutionApplied" SET DATA TYPE VARCHAR(5000),
ALTER COLUMN "evaluationComment" SET DATA TYPE VARCHAR(1000);

-- CreateIndex
CREATE INDEX "Occurrence_status_finishedAt_idx" ON "Occurrence"("status", "finishedAt");
