-- CreateTable
CREATE TABLE "SearchMiss" (
    "term" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchMiss_pkey" PRIMARY KEY ("term")
);

-- CreateIndex
CREATE INDEX "SearchMiss_count_lastAt_idx" ON "SearchMiss"("count", "lastAt");
