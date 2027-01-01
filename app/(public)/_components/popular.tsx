import { BookRow, BookTile } from "@/components/shared/book-row";
import { getCachedHomeBooks } from "@/lib/queries/home";

export default async function Popular({ taken = [] }: { taken?: string[] }) {
  const { curated, items } = await getCachedHomeBooks();
  if (items.length === 0) return null;

  const heading = curated
    ? "Livros pra descobrir"
    : items.some((i) => i.readers > 0)
      ? "Livros populares no Trapiche"
      : "Livros brasileiros pra descobrir";

  return (
    <section
      id="populares"
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="06 Populares"
    >
      <h2 className="m-0 pb-4 text-[24px] font-bold text-(--ink-2) tracking-[-0.01em]">
        {heading}
      </h2>
      <BookRow>
        {items.map(({ book, readers }) => {
          const id = book.googleId ?? book.id;
          return (
            <BookTile
              key={book.id}
              book={book}
              href={`/book/${id}`}
              morph={taken.includes(id) ? undefined : id}
              note={
                readers > 0
                  ? `${readers.toLocaleString("pt-BR")} ${readers === 1 ? "leitor" : "leitores"}`
                  : book.author
              }
            />
          );
        })}
      </BookRow>
    </section>
  );
}
