import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import Voyage from "@/components/shared/voyage";
import type { Book } from "@/lib/types/book";

export interface ReadingItem {
  book: Book;
  big: string;
  short: string;
  known: boolean;
  progress: number;
  expected?: string | null;
}

export function ReadingFeature({ item: r }: { item: ReadingItem }) {
  return (
    <Link
      prefetch={false}
      href={`/book/${r.book.id}`}
      className="deep group grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[168px_minmax(0,1fr)] gap-x-5 sm:gap-x-9 gap-y-4 rounded-[30px] p-5 sm:p-8 text-(--cream)"
    >
      <div className="sm:row-span-2 transition-transform duration-300 ease-out group-hover:-rotate-2">
        <CoverMorph id={r.book.id}>
          <BookCover
            book={r.book}
            size="md"
            loading="eager"
            sizes="168px"
            style={{ width: "100%", aspectRatio: "2/3" }}
          />
        </CoverMorph>
      </div>
      <div className="min-w-0 self-center sm:self-start">
        <div className="font-display text-[20px] sm:text-[32px] font-bold leading-[1.1] tracking-[-0.015em] line-clamp-3">
          {r.book.title}
        </div>
        <div className="mt-1.5 text-[14px] text-(--cream-deep) truncate">
          {r.book.author}
        </div>
      </div>
      <div className="col-span-2 sm:col-span-1 self-end">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-[40px] font-extrabold leading-none tracking-[-0.03em] text-(--yellow)">
            {r.big}
          </span>
          <span className="tabular-nums text-[14px] text-(--cream-deep)">
            {r.short !== r.big && r.short}
          </span>
        </div>
        {r.known && (
          <Voyage
            percent={r.progress}
            label={`Progresso de ${r.book.title}`}
            tone="deep"
            size="md"
          />
        )}
        <span className="mt-5 h-11 px-5 rounded-full bg-(--yellow) text-(--ink) text-[14px] font-semibold inline-flex items-center">
          Atualizar progresso
        </span>
      </div>
    </Link>
  );
}

export function ReadingRow({
  item: r,
  morph = true,
}: {
  item: ReadingItem;
  morph?: boolean;
}) {
  const cover = (
    <BookCover
      book={r.book}
      size="sm"
      sizes="64px"
      style={{ width: "100%", aspectRatio: "2/3" }}
    />
  );
  return (
    <Link
      prefetch={false}
      href={`/book/${r.book.id}`}
      className="group flex items-center gap-4 min-w-0"
    >
      <div className="w-16 shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-3">
        {morph ? <CoverMorph id={r.book.id}>{cover}</CoverMorph> : cover}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[16px] font-semibold text-(--ink) leading-tight line-clamp-1 group-hover:underline underline-offset-3">
          {r.book.title}
        </div>
        <div className="mt-0.5 text-[13px] text-(--ink-3) truncate">
          {r.book.author}
        </div>
        {r.known && (
          <Voyage
            percent={r.progress}
            label={`Progresso de ${r.book.title}`}
            size="sm"
            pier={false}
          />
        )}
        <div className="mt-1.5 flex justify-between gap-3 tabular-nums text-[13px] text-(--ink-3)">
          <span>
            <strong className="font-semibold text-(--ink)">{r.big}</strong>{" "}
            {r.short !== r.big && r.short}
          </span>
          {r.expected && <span className="truncate">{r.expected}</span>}
        </div>
      </div>
    </Link>
  );
}
