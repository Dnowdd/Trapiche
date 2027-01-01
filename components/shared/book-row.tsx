import type { ReactNode } from "react";
import Link from "next/link";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";
import BookCover from "./book-cover";
import CoverMorph from "./cover-morph";

export const SCROLL_ROW =
  "flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain scroll-px-4 sm:scroll-px-8 -mx-4 px-4 sm:-mx-8 sm:px-8 pt-2 -mt-2 pb-3 -mb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export function BookRow({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        SCROLL_ROW,
        "gap-4 lg:grid lg:grid-cols-8 lg:overflow-visible lg:mx-0 lg:px-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BookTile({
  book,
  href = `/book/${book.id}`,
  note,
  morph,
  className,
  delay,
  rel,
}: {
  book: Book;
  href?: string;
  note: string;
  morph?: string;
  className?: string;
  delay?: number;
  rel?: string;
}) {
  const cover = (
    <BookCover
      book={book}
      size="md"
      sizes="(max-width: 1024px) 128px, 150px"
      style={{ width: "100%", aspectRatio: "2/3" }}
    />
  );
  return (
    <Link
      prefetch={false}
      href={href}
      rel={rel}
      className={cn(
        "group w-28 sm:w-32 lg:w-auto min-w-0 shrink-0 snap-start flex flex-col gap-2",
        className,
      )}
      style={delay == null ? undefined : { animationDelay: `${delay}ms` }}
    >
      <div className="transition-transform duration-200 ease-out group-hover:-translate-y-1.5">
        {morph ? <CoverMorph id={morph}>{cover}</CoverMorph> : cover}
      </div>
      <div className="text-[14px] font-semibold text-(--ink-2) tracking-[-0.005em] leading-tight line-clamp-2">
        {book.title}
      </div>
      <div className="text-[12px] text-(--ink-4) -mt-1 line-clamp-2">
        {note}
      </div>
    </Link>
  );
}
