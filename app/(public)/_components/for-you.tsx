import { BookRow, BookTile } from "@/components/shared/book-row";
import { getForYou } from "@/lib/queries/home-shelves";

export default async function ForYou({
  userId,
  taken,
}: {
  userId: string;
  taken: string[];
}) {
  const items = await getForYou(userId);
  if (items.length === 0) return null;

  return (
    <section
      id="pra-voce"
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="Pra você"
    >
      <h2 className="m-0 pb-4 text-[24px] font-bold text-(--ink-2) tracking-[-0.01em]">
        Pra você ler depois
      </h2>
      <BookRow>
        {items.map(({ book, reason }) => (
          <BookTile
            key={book.id}
            book={book}
            morph={taken.includes(book.id) ? undefined : book.id}
            note={reason}
          />
        ))}
      </BookRow>
    </section>
  );
}
