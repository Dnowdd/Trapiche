-- AlterTable
ALTER TABLE "Book" ADD COLUMN "addedById" TEXT;

-- CreateIndex
CREATE INDEX "Book_addedById_idx" ON "Book"("addedById");

-- AddForeignKey
ALTER TABLE "Book" ADD CONSTRAINT "Book_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
