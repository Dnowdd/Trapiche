import type { Metadata } from "next";
import { Suspense } from "react";
import Personal from "@/components/shared/personal";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  anonymousBundle,
  BOOK_PLACEHOLDER,
  getPublicBook,
  getViewerBook,
} from "@/lib/queries/book-page";
import { authorHref } from "@/lib/links";
import { isOpenLibraryId } from "@/lib/open-library";
import { isManualId } from "@/lib/manual-books";
import ManualBookEditor from "@/components/books/manual-book-editor";
import BookHero from "./_components/book-hero";
import InLists from "./_components/in-lists";
import MyReading from "./_components/my-reading";
import MyReadings from "./_components/my-readings";
import ReviewsSection from "./_components/reviews-section";
import TechDetails from "./_components/tech-details";
import QuotesSection from "./_components/quotes-section";
import SeriesCard from "./_components/series-card";
import BookTags from "@/components/tags/book-tags";
import BookEditor from "./_components/book-editor";
import WhereToBuy from "./_components/where-to-buy";
import LoanControl from "@/components/loans/loan-control";
import {
  bookJsonLd,
  breadcrumbJsonLd,
  clip,
  JsonLd,
  SITE_NAME,
} from "@/lib/seo";
import {
  EditionsSkeleton,
  EditionsSlot,
  MoreSkeleton,
  MoreSlot,
} from "./_components/streamed";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return [{ id: BOOK_PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const pub = await getPublicBook(id);
  if (!pub || pub.redirect !== null) return {};
  const book = pub.data.book;
  const by = book.authors.length ? ` de ${book.authors.join(", ")}` : "";
  const year = book.publishedDate?.slice(0, 4);
  const description = book.description
    ? clip(`${book.title}${by}: ${book.description}`, 158)
    : `${book.title}${by}${year ? ` (${year})` : ""}. Resenhas, citações, notas e listas de leitores no Trapiche.`;
  const title = book.authors[0]
    ? `${book.title}, de ${book.authors[0]}`
    : book.title;
  return {
    title,
    description,
    alternates: { canonical: `/book/${book.id}` },
    robots:
      isManualId(book.id) && !book.curatedAt
        ? { index: false, follow: true }
        : undefined,
    keywords: [
      book.title,
      ...book.authors,
      ...book.categories,
      "resenha",
      "livro",
    ],
    openGraph: {
      type: "book",
      title,
      description,
      url: `/book/${book.id}`,
      siteName: SITE_NAME,
      locale: "pt_BR",
      authors: book.authors,
      isbn: book.isbn13 ?? book.isbn10 ?? undefined,
      releaseDate: book.publishedDate ?? undefined,
      tags: book.categories,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function BookDetailPage({ params }: Props) {
  const { id } = await params;
  const pub = await getPublicBook(id);
  if (!pub) notFound();
  if (pub.redirect !== null) redirect(`/book/${pub.redirect}`);
  const { data, series } = pub;
  const anonymous = anonymousBundle(pub);
  const load = () => getViewerBook(id);
  const jsonLd = [
    bookJsonLd({
      ...data.book,
      rating: data.rating,
      reviews: data.reviews.items
        .filter((r) => !r.spoiler && r.text)
        .slice(0, 3)
        .map((r) => ({
          name: r.user,
          rating: r.stars,
          text: r.text,
          date: r.publishedAt,
        })),
      series:
        series && !series.empty && series.current
          ? {
              name: series.name,
              slug: series.slug,
              position: series.current.position,
            }
          : null,
    }),
    breadcrumbJsonLd([
      { name: SITE_NAME, path: "/" },
      ...(data.book.authors[0]
        ? [
            {
              name: data.book.authors[0],
              path: authorHref(data.book.authors[0]),
            },
          ]
        : []),
      { name: data.book.title, path: `/book/${data.book.id}` },
    ]),
  ];

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd data={jsonLd} />
      <div className="pt-7 md:pt-10 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <nav className="hidden md:flex items-center gap-2 font-mono text-[11px] text-(--ink-4) tracking-[0.04em] mb-7 uppercase">
          <Link
            prefetch={false}
            href="/"
            className="text-(--ink-4) transition-colors duration-120 hover:text-(--ink-2)"
          >
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span>Livros</span>
          {data.book.authors[0] && (
            <>
              <span className="text-(--ink-5)">/</span>
              <Link
                prefetch={false}
                href={authorHref(data.book.authors[0])}
                className="text-(--ink-4) transition-colors duration-120 hover:text-(--ink-2)"
              >
                {data.book.authors[0]}
              </Link>
            </>
          )}
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2) truncate max-w-80">
            {data.book.title}
          </span>
        </nav>

        <Personal
          anonymous={anonymous}
          load={load}
          render={(b) => (
            <>
              <BookHero data={b.data} today={b.today} />
              {b.tags?.onShelf && (
                <div className="mt-6 flex flex-col gap-3">
                  <BookTags data={b.tags} />
                  {b.loans && (
                    <LoanControl
                      bookId={b.data.book.id}
                      title={b.data.book.title}
                      loans={b.loans}
                      today={b.today}
                    />
                  )}
                </div>
              )}
            </>
          )}
        />

        <div className="mt-12 md:mt-14 grid gap-12 lg:gap-14 items-start lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-12 min-w-0">
            <Personal
              anonymous={anonymous}
              load={load}
              render={(b) => (
                <>
                  <MyReading data={b.data} today={b.today} />
                  <MyReadings data={b.data} today={b.today} />
                  <ReviewsSection data={b.data} />
                  <QuotesSection
                    quotes={b.quotes}
                    bookId={b.data.book.id}
                    bookTitle={b.data.book.title}
                    loggedIn={b.loggedIn}
                    currentPage={b.data.viewer?.currentPage || null}
                  />
                  <InLists lists={b.data.lists} />
                </>
              )}
            />
          </div>
          <aside className="min-w-0 flex flex-col gap-10 order-first lg:order-none lg:sticky lg:top-6">
            <Personal
              anonymous={anonymous}
              load={load}
              render={(b) => b.series && <SeriesCard series={b.series} />}
            />
            <Suspense fallback={<EditionsSkeleton />}>
              <EditionsSlot
                book={data.book}
                languageLabel={data.languageLabel}
              />
            </Suspense>
            <WhereToBuy book={data.book} />
            <Personal
              anonymous={anonymous}
              load={load}
              render={(b) => (
                <TechDetails
                  book={b.data.book}
                  language={b.data.languageLabel}
                  updated={b.syncedAgo}
                  admin={
                    b.admin &&
                    (isOpenLibraryId(b.data.book.id) ||
                      isManualId(b.data.book.id)) ? (
                      <BookEditor book={b.data.book} />
                    ) : b.ownEdit ? (
                      <ManualBookEditor
                        bookId={b.data.book.id}
                        initial={{
                          title: b.data.book.title,
                          subtitle: b.data.book.subtitle ?? "",
                          authors: b.data.book.authors.join(", "),
                          publisher: b.data.book.publisher ?? "",
                          publishedDate: b.data.book.publishedDate ?? "",
                          pageCount: b.data.book.pageCount
                            ? String(b.data.book.pageCount)
                            : "",
                          language: b.data.book.language ?? "",
                          isbn: b.data.book.isbn13 ?? b.data.book.isbn10 ?? "",
                        }}
                      />
                    ) : null
                  }
                />
              )}
            />
          </aside>
        </div>

        <Suspense fallback={<MoreSkeleton />}>
          <MoreSlot book={data.book} />
        </Suspense>
      </div>
    </div>
  );
}
