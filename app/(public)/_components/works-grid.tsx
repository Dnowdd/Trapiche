import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import { LiftCover, ShelfGrid } from "@/components/shared/shelf";
import type { PersonWork } from "@/lib/queries/people";

export default function WorksGrid({
  works,
  showAuthor,
}: {
  works: PersonWork[];
  showAuthor?: boolean;
}) {
  return (
    <ShelfGrid>
      {works.map(({ cover, year, editions }) => (
        <Link
          prefetch={false}
          href={`/book/${cover.id}`}
          key={cover.id}
          className="group flex flex-col min-w-0"
        >
          <LiftCover>
            <CoverMorph id={cover.id}>
              <BookCover
                book={cover}
                size="md"
                sizes="(max-width: 640px) 33vw, 200px"
                style={{ width: "100%", aspectRatio: "2/3" }}
              />
            </CoverMorph>
          </LiftCover>
          <div className="text-[14px] font-semibold text-(--ink-2) leading-tight line-clamp-2">
            {cover.title}
          </div>
          <div className="mt-0.5 text-[12px] text-(--ink-4) leading-snug">
            {[showAuthor ? cover.author : null, year]
              .filter(Boolean)
              .join(", ")}
            {editions > 1 && (
              <span className="block text-(--ink-5)">{editions} edições</span>
            )}
          </div>
        </Link>
      ))}
    </ShelfGrid>
  );
}

export function GoogleWorks({
  works,
  showAuthor,
}: {
  works: PersonWork[];
  showAuthor?: boolean;
}) {
  if (works.length === 0) return null;
  return (
    <section className="mt-14 pt-10 border-t border-(--rule)">
      <div className="flex items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="m-0 text-[20px] font-bold tracking-[-0.015em] text-(--ink)">
            Mais no Google Books
          </h2>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- Google's branding rules require the unaltered official badge. */}
        <img
          src="/powered-by-google.png"
          alt="Powered by Google"
          width={62}
          height={30}
          className="h-6 w-auto"
        />
      </div>
      <WorksGrid works={works} showAuthor={showAuthor} />
    </section>
  );
}
