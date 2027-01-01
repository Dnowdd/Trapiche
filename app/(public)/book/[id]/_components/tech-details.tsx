import Link from "next/link";
import { publisherHref } from "@/lib/links";
import { fmtPublished } from "@/lib/books";
import { bookSource } from "@/lib/book-source";
import type { BookPageData } from "@/lib/queries/book";
import Fold from "@/components/shared/fold";
import ReportButton from "@/components/moderation/report-button";

export default function TechDetails({
  book,
  ownPages,
  language,
  updated,
  loggedIn,
  admin,
}: {
  book: BookPageData["book"];
  ownPages: number | null;
  language: string | null;
  updated: string;
  loggedIn: boolean;
  admin?: React.ReactNode;
}) {
  const source = bookSource(book.id);
  const rows = [
    {
      label: "Editora",
      value: book.publisher,
      href: book.publisher ? publisherHref(book.publisher) : undefined,
    },
    { label: "Publicação", value: fmtPublished(book.publishedDate) },
    { label: "Páginas", value: book.pageCount?.toString() },
    { label: "Páginas do seu exemplar", value: ownPages?.toString() },
    { label: "Idioma", value: language },
    { label: "Dimensões", value: book.dimensions },
    { label: "ISBN-13", value: book.isbn13, mono: true },
    { label: "ISBN-10", value: book.isbn10, mono: true },
  ].filter((r) => r.value);

  const report = (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
      <Link
        prefetch={false}
        href={`/suporte/novo?livro=${encodeURIComponent(book.id)}`}
        className="text-[13px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
      >
        Dados errados? Avise a gente
      </Link>
      <ReportButton
        target={{ bookId: book.id }}
        loggedIn={loggedIn}
        className="text-[13px] text-(--ink-3) border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
      >
        Denunciar livro
      </ReportButton>
      {admin}
    </div>
  );

  if (rows.length === 0 && source !== "reader")
    return (
      <Fold title="Esta edição" small>
        {report}
      </Fold>
    );

  return (
    <Fold title="Esta edição" small>
      {rows.length > 0 && (
        <dl className="m-0 grid">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex justify-between gap-4 py-2.5 border-b border-(--rule) last:border-b-0"
            >
              <dt className="text-[13px] text-(--ink-4) shrink-0">{r.label}</dt>
              <dd
                className={[
                  "m-0 text-right text-(--ink-2) font-medium min-w-0 break-words",
                  r.mono ? "tabular-nums text-[13px]" : "text-[14px]",
                ].join(" ")}
              >
                {"href" in r && r.href ? (
                  <Link
                    prefetch={false}
                    href={r.href}
                    className="hover:underline underline-offset-2"
                  >
                    {r.value}
                  </Link>
                ) : (
                  r.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {source === "reader" ? (
        <div className="mt-2 text-[12px] text-(--ink-5)">
          {book.curatedAt
            ? "Cadastrado por um leitor e conferido pela equipe"
            : "Cadastrado por um leitor. Os dados ainda não foram conferidos pela equipe."}
        </div>
      ) : source === "cbl" ? (
        <div className="mt-2 text-[12px] text-(--ink-5)">
          Via Câmara Brasileira do Livro, atualizado em {updated}
        </div>
      ) : source === "isbndb" ? (
        <div className="mt-2 text-[12px] text-(--ink-5)">
          Via ISBNdb, atualizado em {updated}
        </div>
      ) : source === "open_library" ? (
        <div className="mt-2 text-[12px] text-(--ink-5)">
          Via{" "}
          <a
            href={`https://openlibrary.org/books/${book.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-(--ink-3)"
          >
            Open Library
          </a>
          , atualizado em {updated}
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-3 text-[12px] text-(--ink-5)">
          {/* eslint-disable-next-line @next/next/no-img-element -- Google's branding rules require the unaltered official badge. */}
          <img
            src="/powered-by-google.png"
            alt="Powered by Google"
            width={62}
            height={30}
            className="h-5 w-auto"
          />
          <a
            href={`https://books.google.com/books?id=${encodeURIComponent(book.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-(--ink-3)"
          >
            Ver no Google Books
          </a>
        </div>
      )}
      {report}
    </Fold>
  );
}
