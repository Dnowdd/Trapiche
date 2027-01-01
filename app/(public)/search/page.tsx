import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { after } from "next/server";
import { toCover, volumeToRow } from "@/lib/books";
import { isCblId } from "@/lib/cbl";
import { bestCover } from "@/lib/cover-probe";
import { authorHref } from "@/lib/links";
import { initialsOf } from "@/lib/queries/book";
import { searchCatalog, withTeamFixes } from "@/lib/queries/curated";
import { searchManualBooks } from "@/lib/queries/manual-books";
import { recordSearchMiss } from "@/lib/search-misses";
import { isCrawler } from "@/lib/crawlers";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { withinReach } from "@/lib/reach";
import { cn } from "@/lib/utils";
import type { GoogleBooksVolume } from "@/lib/types/book";
import Popular from "../_components/popular";
import ThemesStrip from "../_components/themes-strip";
import WorksGrid, { GoogleWorks } from "../_components/works-grid";

const OUTAGE =
  "A busca está fora do ar agora. Tente de novo em alguns minutos.";

interface Props {
  searchParams: Promise<{ q?: string; lang?: string }>;
}

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const { q } = await searchParams;
  return {
    title: q ? `Busca: ${q}` : "Busca de livros",
    description: "Busque livros por título, autor ou ISBN no Trapiche.",
    robots: q ? { index: false, follow: true } : undefined,
    alternates: { canonical: "/search" },
  };
}

const SEARCHES_PER_MINUTE = 30;
const SEARCHES_PER_DAY = 400;

async function search(query: string) {
  const request = await headers();
  const ip = clientIp(request);
  const machine =
    isCrawler(request.get("user-agent")) ||
    (await rateLimited(`search-page:${ip}`, SEARCHES_PER_MINUTE, 60_000)) ||
    (await rateLimited(
      `search-page-day:${ip}`,
      SEARCHES_PER_DAY,
      24 * 3_600_000,
    ));
  return withinReach(machine ? "stored" : "everything", () =>
    searchCatalog(query, 40, { thorough: true }),
  );
}

async function toWork(v: GoogleBooksVolume, editions: number) {
  const row = volumeToRow(v);
  return {
    cover: toCover({ ...row, coverUrl: await bestCover(row.coverUrl) }),
    year: row.publishedDate?.slice(0, 4) ?? null,
    editions,
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const { q = "", lang } = await searchParams;
  const query = q.trim();
  const onlyPt = lang === "pt";
  const [result, manual] =
    query.length >= 2
      ? await Promise.all([
          search(query),
          searchManualBooks(query).catch(() => []),
        ])
      : [null, []];
  if (
    result &&
    !result.degraded &&
    !result.works.length &&
    !result.google.length &&
    !manual.length
  ) {
    const ip = clientIp(await headers());
    after(() => recordSearchMiss(query, ip));
  }
  const readers = manual.map((b) => ({
    cover: toCover(b),
    year: b.publishedDate?.slice(0, 4) ?? null,
    editions: 1,
  }));
  const addHref = `/livro/novo?${new URLSearchParams(
    /^[\d\s-]{10,17}[xX]?$/.test(query) ? { isbn: query } : { titulo: query },
  )}`;

  const mains = await withTeamFixes(result?.works.map((w) => w.main) ?? []);
  const works = result
    ? await Promise.all(
        result.works
          .map(({ editions }, i) => ({ main: mains[i], editions }))
          .filter(
            ({ main }) =>
              !onlyPt ||
              main.volumeInfo.language?.startsWith("pt") ||
              isCblId(main.id),
          )
          .map(({ main, editions }) => toWork(main, editions.length)),
      )
    : [];
  const google = result
    ? await Promise.all(result.google.map((v) => toWork(v, 1)))
    : [];
  const toggleHref = `/search?${new URLSearchParams({
    q: query,
    ...(onlyPt ? {} : { lang: "pt" }),
  })}`;

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div
        className={cn(
          "pt-7 md:pt-10 px-4 sm:px-8 lg:px-20",
          result && "pb-12 md:pb-15",
        )}
      >
        <h1 className="m-0 mt-2 text-[28px] md:text-[40px] font-extrabold tracking-[-0.025em] leading-[1.05] text-(--ink)">
          {query ? `“${query}”` : "O que você quer ler?"}
        </h1>
        {!result && (
          <p className="m-0 mt-3 max-w-[56ch] text-[16px] sm:text-[18px] leading-[1.55] text-(--ink-3) text-pretty">
            {query
              ? "Escreva pelo menos duas letras para buscar."
              : "Busque por título, autor ou ISBN. Sem nada em mente? Comece por um tema ou pelos livros que estão na estante de outros leitores."}
          </p>
        )}

        {result && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px] text-(--ink-3)">
            <span>
              {works.length === 0
                ? "Nada no nosso catálogo"
                : `${works.length} ${works.length === 1 ? "obra" : "obras"}`}
            </span>
            <Link
              prefetch={false}
              href={toggleHref}
              className={[
                "h-8 px-3 rounded-full border inline-flex items-center text-[13px] font-medium",
                onlyPt
                  ? "bg-(--ink-2) text-(--yellow) border-(--ink-2)"
                  : "border-[rgba(var(--ink-rgb),0.18)] text-(--ink-2) hover:bg-(--yellow-soft)",
              ].join(" ")}
            >
              Só em português
            </Link>
          </div>
        )}

        {result?.corrected && (
          <p className="m-0 mt-4 text-[14px] text-(--ink-3)">
            Mostrando resultados para{" "}
            <strong className="font-semibold text-(--ink-2)">
              {result.corrected}
            </strong>
          </p>
        )}

        {result && result.authors.length > 0 && (
          <section className="mt-8">
            <div className="tabular-nums text-[12px] text-(--ink-4) mb-3">
              Autores
            </div>
            <div className="flex flex-wrap gap-3">
              {result.authors.map((a) => (
                <Link
                  prefetch={false}
                  key={a.name}
                  href={authorHref(a.name)}
                  className="flex items-center gap-3 bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.08)] rounded-[14px] py-2.5 pl-2.5 pr-4 hover:bg-(--yellow-soft)"
                >
                  <span className="w-9 h-9 rounded-full bg-(--yellow) border border-(--ink-2) flex items-center justify-center text-[13px] font-bold text-(--ink-2)">
                    {initialsOf(a.name)}
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold text-(--ink)">
                      {a.name}
                    </span>
                    <span className="block text-[13px] text-(--ink-4)">
                      {a.works} obras
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {works.length > 0 && (
          <section className="mt-10">
            <WorksGrid works={works} showAuthor />
          </section>
        )}

        {result &&
          works.length === 0 &&
          google.length === 0 &&
          readers.length === 0 && (
            <p className="mt-10 text-[14px] text-(--ink-3)">
              {result.degraded
                ? OUTAGE
                : "Nada encontrado. Tente outro termo, o nome do autor ou o ISBN."}
            </p>
          )}

        {result?.degraded && readers.length > 0 && (
          <p className="mt-10 text-[14px] text-(--ink-3)">{OUTAGE}</p>
        )}

        {readers.length > 0 && (
          <section className="mt-14 pt-10 border-t border-(--rule)">
            <h2 className="m-0 mb-5 text-[20px] font-bold tracking-[-0.015em] text-(--ink)">
              Cadastrados por leitores
            </h2>
            <WorksGrid works={readers} showAuthor />
          </section>
        )}

        <GoogleWorks works={google} showAuthor />

        {result && (
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[rgba(var(--ink-rgb),0.08)] bg-(--cream-card) px-5 py-4">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-(--ink-2)">
                Não achou o livro?
              </div>
              <div className="text-[14px] text-(--ink-3)">
                Cadastre com título, autor e ISBN. Leva um minuto.
              </div>
            </div>
            <Link
              prefetch={false}
              href={addHref}
              className="h-10 px-4 rounded-full bg-(--ink-2) text-(--yellow) text-[14px] font-semibold inline-flex items-center"
            >
              Cadastrar livro
            </Link>
          </div>
        )}
      </div>
      {!result && (
        <div className="mt-10 flex flex-col gap-14 pb-14 md:mt-12 md:gap-18 md:pb-20">
          <ThemesStrip />
          <Popular />
        </div>
      )}
    </div>
  );
}
