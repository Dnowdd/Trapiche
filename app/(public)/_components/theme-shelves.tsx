import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import { getThemeShelves } from "@/lib/queries/home-shelves";

export default async function ThemeShelves({ userId }: { userId: string }) {
  const shelves = await getThemeShelves(userId).catch(() => []);

  return shelves.map(({ heading, books }) => (
    <section
      key={heading}
      aria-label={heading}
      className="px-4 sm:px-8 lg:px-20"
      data-screen-label={heading}
    >
      <h2 className="m-0 pb-4 text-[22px] font-bold text-(--ink-2) tracking-[-0.01em]">
        {heading}
      </h2>
      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain scroll-px-4 sm:scroll-px-8 -mx-4 px-4 sm:-mx-8 sm:px-8 pt-1 -mt-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-8 lg:overflow-visible lg:mx-0 lg:px-0">
        {books.map((book) => (
          <Link
            prefetch={false}
            href={`/book/${book.id}`}
            className="w-28 sm:w-32 lg:w-auto shrink-0 snap-start flex flex-col gap-2 transition-transform duration-120 hover:-translate-y-0.5"
            key={book.id}
          >
            <BookCover
              book={book}
              size="md"
              style={{ width: "100%", aspectRatio: "2/3" }}
            />
            <div className="text-[13px] font-semibold text-(--ink-2) tracking-[-0.005em] leading-tight line-clamp-2">
              {book.title}
            </div>
            <div className="text-[12px] text-(--ink-4) -mt-1 line-clamp-1">
              {book.author}
            </div>
          </Link>
        ))}
      </div>
    </section>
  ));
}
