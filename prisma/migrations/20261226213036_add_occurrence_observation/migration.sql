-- AlterEnum
ALTER TYPE "HistoryEventType" ADD VALUE 'observation_updated';

-- AlterTable
ALTER TABLE "Occurrence" ADD COLUMN     "observation" VARCHAR(1000);
