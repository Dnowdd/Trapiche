import { cacheLife } from "next/cache";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import { OnShelf, ShelfGrid } from "@/components/shared/shelf";
import { getHomePopular } from "@/lib/queries/home";

const Popular = async () => {
  "use cache";
  cacheLife("hours");
  const items = await getHomePopular();
  if (items.length === 0) return null;

  const shelved = items.some((i) => i.readers > 0);

  return (
    <section
      id="populares"
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="06 Populares"
    >
      <div className="pb-5">
        <h2 className="m-0 text-[24px] md:text-[28px] font-bold text-(--ink)">
          {shelved ? "Livros populares no Trapiche" : "Clássicos pra descobrir"}
        </h2>
      </div>

      <ShelfGrid className="lg:grid-cols-8">
        {items.map(({ book, readers }) => (
          <Link
            prefetch={false}
            href={`/book/${book.googleId ?? book.id}`}
            className="group flex flex-col min-w-0"
            key={book.id}
          >
            <OnShelf>
              <BookCover
                book={book}
                size="md"
                style={{ width: "100%", aspectRatio: "2/3" }}
              />
            </OnShelf>
            <div className="text-[14px] font-semibold text-(--ink-2) leading-tight line-clamp-2">
              {book.title}
            </div>
            <div className="mt-0.5 text-[12px] text-(--ink-4) truncate">
              {readers > 0
                ? `${readers.toLocaleString("pt-BR")} ${readers === 1 ? "leitor" : "leitores"}`
                : book.author}
            </div>
          </Link>
        ))}
      </ShelfGrid>
    </section>
  );
};

export default Popular;
