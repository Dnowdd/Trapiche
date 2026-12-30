import { cacheLife } from "next/cache";
import { type CSSProperties } from "react";
import Avatar from "@/components/shared/avatar";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import Stars from "@/components/shared/stars";
import SpoilerText from "@/components/shared/spoiler-text";
import { getHomeReviews } from "@/lib/queries/home";
import { ANY_MEMBER } from "@/lib/photos";
import { HOME_TAG, readerTag, reviewTag, tagWith } from "@/lib/cache-tags";

const REVIEW_BOOK_STYLE: CSSProperties = {
  width: 42,
  height: 60,
  borderRadius: 3,
  flexShrink: 0,
  padding: "6px 5px",
};

type HomeReviews = Awaited<ReturnType<typeof getHomeReviews>>;

const Reviews = async ({ members = false }: { members?: boolean }) => {
  "use cache";
  cacheLife("hours");
  const reviews = await getHomeReviews(
    undefined,
    null,
    members ? ANY_MEMBER : null,
  );
  tagWith([
    HOME_TAG,
    ...reviews.flatMap((r) => [reviewTag(r.id), readerTag(r.handle)]),
  ]);
  return <ReviewsSection reviews={reviews} />;
};

export async function ReaderReviews({ viewerId }: { viewerId: string }) {
  return <ReviewsSection reviews={await getHomeReviews(undefined, viewerId)} />;
}

function ReviewsSection({ reviews }: { reviews: HomeReviews }) {
  if (reviews.length === 0) return null;

  return (
    <section
      id="resenhas"
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="07 Resenhas"
    >
      <div className="pb-4">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.06em] uppercase mb-1.5">
          Resenhas
        </div>
        <h2 className="m-0 text-[22px] font-bold text-(--ink-2) tracking-[-0.01em]">
          O que os leitores acharam
        </h2>
      </div>

      <div className="grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r) => (
          <article
            className="bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[14px] py-4.5 px-5 flex flex-col gap-3"
            key={r.id}
          >
            <Link
              prefetch={false}
              href={`/book/${r.book.id}`}
              className="flex items-center gap-3 group"
            >
              <BookCover
                book={r.book}
                size="sm"
                sizes="42px"
                style={REVIEW_BOOK_STYLE}
              />
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="text-[13px] font-bold text-(--ink-2) tracking-[-0.005em] truncate group-hover:underline">
                  {r.book.title}
                </div>
                <div className="text-[11px] text-(--ink-4) truncate">
                  {r.book.author}
                </div>
                <Stars value={r.stars} className="text-[13px]" />
              </div>
            </Link>

            <SpoilerText
              spoiler={r.spoiler}
              className="m-0 text-[13px] leading-[1.55] text-(--ink-3) line-clamp-5 whitespace-pre-line"
            >
              {r.text}
            </SpoilerText>

            <div className="mt-auto flex items-center justify-between border-t border-(--rule) pt-3 text-[11px]">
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
              <span className="text-(--ink-4) font-mono text-[10px] tracking-[0.04em] shrink-0">
                {r.date}
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default Reviews;
