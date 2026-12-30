-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "hiddenAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "bookId" TEXT;

-- CreateIndex
CREATE INDEX "Book_hiddenAt_idx" ON "Book"("hiddenAt");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hide books whose every ISBN is impossible (same rules as lib/isbn.ts).
UPDATE "Book" AS b SET "hiddenAt" = CURRENT_TIMESTAMP
WHERE (coalesce(b."isbn13", '') <> '' OR coalesce(b."isbn10", '') <> '')
  AND NOT EXISTS (
    SELECT 1
    FROM (VALUES (b."isbn13"), (b."isbn10")) AS given (raw)
    CROSS JOIN LATERAL (
      SELECT upper(regexp_replace(given.raw, '[^[:alnum:]]', '', 'g')) AS isbn
    ) AS clean
    WHERE CASE
      WHEN isbn ~ '^97[89][0-9]{10}$' THEN
        isbn NOT LIKE '9790%'
        AND substr(isbn, 4, 9) !~ '^([0-9])\1{8}$'
        AND substr(isbn, 4, 9) NOT IN ('012345678', '123456789', '987654321')
        AND (
          SELECT sum(substr(isbn, i, 1)::int * CASE WHEN i % 2 = 0 THEN 3 ELSE 1 END)
          FROM generate_series(1, 13) AS i
        ) % 10 = 0
      WHEN isbn ~ '^[0-9]{9}[0-9X]$' THEN
        substr(isbn, 1, 9) !~ '^([0-9])\1{8}$'
        AND substr(isbn, 1, 9) NOT IN ('012345678', '123456789', '987654321')
        AND (
          SELECT sum(replace(substr(isbn, i, 1), 'X', '10')::int * (11 - i))
          FROM generate_series(1, 10) AS i
        ) % 11 = 0
      ELSE FALSE
    END
  );
