import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { BookBundle } from "@/lib/queries/book-page";
import { authorHref } from "@/lib/links";
import { isGoogleBook } from "@/lib/book-source";
import { isManualId } from "@/lib/manual-books";
import ManualBookEditor from "@/components/books/manual-book-editor";
import CoverSea, { seaCover } from "@/components/shared/cover-sea";
import BookHero from "./book-hero";
import InLists from "./in-lists";
import MyReading from "./my-reading";
import MyReadings from "./my-readings";
import ReviewsSection from "./reviews-section";
import TechDetails from "./tech-details";
import QuotesSection from "./quotes-section";
import SeriesCard from "./series-card";
import BookTags from "@/components/tags/book-tags";
import BookEditor from "./book-editor";
import WhereToBuy from "./where-to-buy";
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
} from "./streamed";

export function bookMetadata(pub: BookBundle): Metadata {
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

export default function BookView({ bundle: b }: { bundle: BookBundle }) {
  if (!b) notFound();
  if (b.redirect !== null) redirect(`/book/${b.redirect}`);
  const { data, series } = b;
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
  const pagesReach = !b.admin
    ? "mine"
    : isGoogleBook(b.data.book.id)
      ? "google"
      : "everyone";

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      {!b.loggedIn && <JsonLd data={jsonLd} />}
      <div className="relative pt-7 md:pt-8 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <CoverSea covers={[seaCover(data.book.cover)]} />
        <nav className="relative hidden md:flex w-fit max-w-full items-center gap-2 h-8 px-3.5 rounded-full bg-(--cream) text-[13px] text-(--ink-3) mb-6">
          <Link
            prefetch={false}
            href="/"
            className="shrink-0 transition-colors duration-120 hover:text-(--ink)"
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
                className="shrink-0 transition-colors duration-120 hover:text-(--ink)"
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

        <div className="relative">
          <BookHero
            data={b.data}
            today={b.today}
            admin={b.admin}
            pagesReach={pagesReach}
          >
            {(b.tags?.onShelf || b.loans?.open) && (
              <div className="mt-6 flex flex-col gap-3">
                {b.tags?.onShelf && <BookTags data={b.tags} />}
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
          </BookHero>
        </div>
        <MyReading data={b.data} today={b.today} pagesReach={pagesReach} />

        <div className="mt-12 md:mt-14 grid lg:gap-14 items-start lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-y-12 min-w-0">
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
          </div>
          <aside className="min-w-0 flex flex-col lg:gap-10 lg:sticky lg:top-6">
            {b.series && <SeriesCard series={b.series} />}
            <Suspense fallback={<EditionsSkeleton />}>
              <EditionsSlot
                book={data.book}
                languageLabel={data.languageLabel}
                reach={b.reach}
              />
            </Suspense>
            <WhereToBuy book={data.book} />
            <TechDetails
              book={b.data.book}
              ownPages={b.data.viewer?.ownPageCount ?? null}
              language={b.data.languageLabel}
              updated={b.synced}
              loggedIn={b.loggedIn}
              admin={
                b.admin && !isGoogleBook(b.data.book.id) ? (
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
          </aside>
        </div>

        <Suspense fallback={<MoreSkeleton />}>
          <MoreSlot book={data.book} reach={b.reach} />
        </Suspense>
      </div>
    </div>
  );
}
