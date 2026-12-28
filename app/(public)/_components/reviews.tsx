import { cacheLife } from "next/cache";
import { type CSSProperties } from "react";
import Avatar from "@/components/shared/avatar";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import Stars from "@/components/shared/stars";
import SpoilerText from "@/components/shared/spoiler-text";
import { getHomeReviews } from "@/lib/queries/home";
import { readerTag, reviewTag, tagWith } from "@/lib/cache-tags";

const REVIEW_BOOK_STYLE: CSSProperties = {
  width: 56,
  height: 84,
  borderRadius: 3,
  flexShrink: 0,
  padding: "6px 5px",
};

const Reviews = async () => {
  "use cache";
  cacheLife("hours");
  const reviews = await getHomeReviews(6);
  tagWith(reviews.flatMap((r) => [reviewTag(r.id), readerTag(r.handle)]));
  if (reviews.length === 0) return null;

  return (
    <section
      id="resenhas"
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="07 Resenhas"
    >
      <div className="pb-6">
        <h2 className="m-0 text-[24px] md:text-[28px] font-bold text-(--ink)">
          O que estão lendo agora
        </h2>
      </div>

      <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r) => (
          <article className="flex flex-col gap-3.5" key={r.id}>
            <Link
              prefetch={false}
              href={`/book/${r.book.id}`}
              className="flex items-center gap-3 group"
            >
              <BookCover
                book={r.book}
                size="sm"
                sizes="56px"
                style={REVIEW_BOOK_STYLE}
              />
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="font-display text-[18px] font-bold leading-tight text-(--ink) line-clamp-2 group-hover:underline">
                  {r.book.title}
                </div>
                <div className="text-[13px] text-(--ink-4) truncate">
                  {r.book.author}
                </div>
                <Stars value={r.stars} className="mt-1 text-[18px]" />
              </div>
            </Link>

            <SpoilerText
              spoiler={r.spoiler}
              className="m-0 text-[16px] leading-[1.55] text-(--ink-2) line-clamp-5 whitespace-pre-line"
            >
              {r.text}
            </SpoilerText>

            <div className="flex items-center justify-between gap-3 text-[13px]">
              <Link
                prefetch={false}
                href={`/u/${r.handle}`}
                className="flex items-center gap-2 text-(--ink-3) min-w-0 hover:text-(--ink)"
              >
                <Avatar
                  name={r.user}
                  image={r.image}
                  size={20}
                  className="border border-(--ink-3)"
                />
                <span className="truncate">
                  <strong className="text-(--ink-2) font-semibold">
                    {r.user}
                  </strong>{" "}
                  @{r.handle}
                </span>
              </Link>
              <span className="text-(--ink-4) tabular-nums text-[12px] shrink-0">
                {r.date}
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

export default Reviews;
