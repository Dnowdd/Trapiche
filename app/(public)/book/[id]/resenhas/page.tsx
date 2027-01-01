import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Pager from "@/components/shared/pager";
import { loadSavedBook } from "@/lib/books";
import { getReviews } from "@/lib/queries/book";
import { parsePageNumber } from "@/lib/page-number";
import { getViewerId } from "@/lib/session";
import ReviewCard from "../_components/review-card";

const PAGE_SIZE = 20;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { id } = await params;
  const { pagina } = await searchParams;
  const book = await loadSavedBook(id);
  if (!book) return {};
  const by = book.authors[0] ? `, de ${book.authors[0]}` : "";
  const page = parsePageNumber(pagina) ?? 1;
  return {
    title: `Resenhas de ${book.title}${page > 1 ? ` · página ${page}` : ""}`,
    description: `O que os leitores acharam de ${book.title}${by}: notas e resenhas da comunidade do Trapiche.`,
    alternates: {
      canonical: `/book/${id}/resenhas${page > 1 ? `?pagina=${page}` : ""}`,
    },
  };
}

export default async function ReviewsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { pagina } = await searchParams;
  const book = await loadSavedBook(id);
  if (!book) notFound();
  const page = parsePageNumber(pagina) ?? 1;
  const viewerId = await getViewerId();
  const reviews = await getReviews(id, viewerId, {
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  });
  const pages = Math.max(1, Math.ceil(reviews.total / PAGE_SIZE));

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="pt-7 md:pt-12.5 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15 max-w-240">
        <div className="flex items-center gap-2 tabular-nums text-[12px] text-(--ink-4) mb-7 ">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <Link
            prefetch={false}
            href={`/book/${id}`}
            className="hover:text-(--ink-2) truncate max-w-80"
          >
            {book.title}
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2)">Resenhas</span>
        </div>
        <h1 className="m-0 mb-7 text-[32px] font-extrabold tracking-[-0.02em] text-(--ink)">
          {reviews.total.toLocaleString("pt-BR")}{" "}
          {reviews.total === 1 ? "resenha" : "resenhas"} de {book.title}
        </h1>
        {reviews.items.length === 0 ? (
          <p className="text-[14px] text-(--ink-3)">
            Ninguém escreveu uma resenha desse livro ainda.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {reviews.items.map((r) => (
              <ReviewCard key={r.id} review={r} loggedIn={viewerId != null} />
            ))}
          </div>
        )}
        <Pager page={page} pages={pages} path={`/book/${id}/resenhas`} />
      </div>
    </div>
  );
}
