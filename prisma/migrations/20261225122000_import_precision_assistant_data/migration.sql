-- AlterTable
ALTER TABLE "ImportRow" ADD COLUMN     "datePrecision" "DatePrecision" NOT NULL DEFAULT 'DAY';

-- AlterTable
ALTER TABLE "AssistantMessage" ADD COLUMN     "withAccountData" BOOLEAN NOT NULL DEFAULT true;
