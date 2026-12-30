-- AlterTable
ALTER TABLE "User" ADD COLUMN     "photoVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC';

-- CreateTable
CREATE TABLE "HomePick" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT,
    "listId" TEXT,
    "bookId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomePick_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HomePick_reviewId_key" ON "HomePick"("reviewId");

-- CreateIndex
CREATE UNIQUE INDEX "HomePick_listId_key" ON "HomePick"("listId");

-- CreateIndex
CREATE UNIQUE INDEX "HomePick_bookId_key" ON "HomePick"("bookId");

-- AddForeignKey
ALTER TABLE "HomePick" ADD CONSTRAINT "HomePick_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomePick" ADD CONSTRAINT "HomePick_listId_fkey" FOREIGN KEY ("listId") REFERENCES "List"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomePick" ADD CONSTRAINT "HomePick_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

