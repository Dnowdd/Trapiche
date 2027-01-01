import type { Metadata } from "next";
import Avatar from "@/components/shared/avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import { EmptyShelf, LiftCover, ShelfGrid } from "@/components/shared/shelf";
import { VISIBILITY_LABEL } from "@/components/lists/visibility";
import { getListPage } from "@/lib/queries/lists";
import { getViewerId } from "@/lib/session";
import ReportButton from "@/components/moderation/report-button";
import CoverSea, { seaCover } from "@/components/shared/cover-sea";
import ListActions from "./_components/list-actions";
import { clip, itemListJsonLd, JsonLd } from "@/lib/seo";
import AddBooks from "./_components/add-books";
import RemoveItem from "./_components/remove-item";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const list = await getListPage(id, await getViewerId());
  if (!list) return {};
  const count = list.items.length;
  const description = list.note
    ? clip(list.note, 158)
    : `${count} ${count === 1 ? "livro" : "livros"} numa lista de ${list.owner.name} no Trapiche${
        list.items.length
          ? `: ${list.items
              .slice(0, 3)
              .map((i) => i.book.title)
              .join(", ")}${count > 3 ? " e mais" : ""}.`
          : "."
      }`;
  const title = `${list.title}, lista de ${list.owner.name}`;
  return {
    title,
    description,
    alternates: { canonical: `/lists/${list.id}` },
    ...(list.visibility !== "PUBLIC" && {
      robots: { index: false, follow: false },
    }),
    openGraph: { title, description, url: `/lists/${list.id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const list = await getListPage(id, await getViewerId());
  if (!list) notFound();

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      {list.visibility === "PUBLIC" && (
        <JsonLd
          data={itemListJsonLd({
            name: list.title,
            description: list.note,
            path: `/lists/${list.id}`,
            books: list.items.map((i) => ({
              id: i.book.id,
              title: i.book.title,
            })),
          })}
        />
      )}
      <div className="relative pt-32 md:pt-8 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <CoverSea
          covers={
            list.items.length
              ? list.items.slice(0, 6).map((i) => seaCover(i.book))
              : [{ color: "#0f6476" }]
          }
          className="h-28 md:h-44"
        />
        <div className="relative hidden md:flex w-fit max-w-full items-center gap-2 h-8 px-3.5 rounded-full bg-(--cream) text-[13px] text-(--ink-3) mb-28">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <Link
            prefetch={false}
            href={`/u/${list.owner.handle}?tab=listas`}
            className="hover:text-(--ink-2)"
          >
            @{list.owner.handle}
          </Link>
          <span className="text-(--ink-5)">/</span>
          <Link
            prefetch={false}
            href="/listas"
            className="hover:text-(--ink-2)"
          >
            Listas
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2) truncate max-w-80">{list.title}</span>
        </div>

        <section className="relative grid gap-6 md:grid-cols-[1fr_auto] md:gap-10 items-end pb-8 border-b border-(--rule)">
          <div className="min-w-0">
            <h1 className="mt-0 mb-3 text-[40px] sm:text-[52px] font-extrabold tracking-[-0.025em] leading-[1.02] text-(--ink) text-balance max-w-200">
              {list.title}
            </h1>
            {list.note && (
              <p className="m-0 text-[16px] text-(--ink-3) leading-[1.55] max-w-170">
                {list.note}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-(--ink-3)">
              <span className="flex items-center gap-2">
                <Avatar
                  name={list.owner.name}
                  image={list.owner.image}
                  size={24}
                  className="border border-(--ink-3)"
                />
                Por{" "}
                <Link
                  prefetch={false}
                  href={`/u/${list.owner.handle}`}
                  className="text-(--ink-2) font-semibold hover:underline"
                >
                  {list.by}
                </Link>
              </span>
              <span className="tabular-nums">
                {[
                  `${list.items.length} ${list.items.length === 1 ? "livro" : "livros"}`,
                  list.visibility === "PUBLIC" &&
                    list.followers > 0 &&
                    `${list.followers.toLocaleString("pt-BR")} ${list.followers === 1 ? "seguidor" : "seguidores"}`,
                  VISIBILITY_LABEL[list.visibility].toLowerCase(),
                  list.viewer.pinned && "fixada no perfil",
                  `atualizada ${list.updated}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </div>
          </div>
          <ListActions list={list} />
        </section>

        {list.hidden && (
          <p
            role="status"
            className="m-0 mt-6 rounded-[14px] bg-(--yellow-soft) px-4 py-3 text-[14px] leading-normal text-(--ink-2)"
          >
            A moderação ocultou esta lista. Só quem participa dela consegue ver.
            Se achar que foi um engano, fale com a gente pelo{" "}
            <Link prefetch={false} href="/suporte" className="underline">
              suporte
            </Link>
            .
          </p>
        )}
        {list.viewer.isMember && (
          <AddBooks
            listId={list.id}
            bookIds={list.items.map((i) => i.book.id)}
          />
        )}
        {list.items.length === 0 ? (
          !list.viewer.isMember && (
            <EmptyShelf title="Lista vazia por enquanto">
              Quem cuida dessa lista ainda não adicionou livros.
            </EmptyShelf>
          )
        ) : (
          <ShelfGrid className="mt-6 md:mt-8">
            {list.items.map((it) => (
              <div key={it.book.id} className="relative group">
                <Link
                  prefetch={false}
                  href={`/book/${it.book.id}`}
                  className="flex flex-col min-w-0"
                >
                  <LiftCover>
                    <CoverMorph id={it.book.id}>
                      <BookCover
                        book={it.book}
                        size="md"
                        style={{ width: "100%", aspectRatio: "2/3" }}
                      />
                    </CoverMorph>
                  </LiftCover>
                  <div className="text-[14px] font-semibold text-(--ink-2) tracking-[-0.005em] leading-tight">
                    {it.book.title}
                  </div>
                  <div className="text-[12px] text-(--ink-4)">
                    {it.book.author}
                  </div>
                  {list.visibility === "SHARED" && (
                    <div className="tabular-nums text-[12px] text-(--ink-5) ">
                      {it.addedBy && `por ${it.addedBy}, `}
                      {it.when}
                    </div>
                  )}
                </Link>
                {list.viewer.isMember && (
                  <RemoveItem listId={list.id} bookId={it.book.id} />
                )}
              </div>
            ))}
          </ShelfGrid>
        )}
        {!list.viewer.isMember && (
          <p className="m-0 mt-12 text-[13px] text-(--ink-4)">
            Viu algo errado nesta lista?{" "}
            <ReportButton
              target={{ listId: list.id }}
              loggedIn={list.viewer.loggedIn}
              className="underline underline-offset-2 cursor-pointer hover:text-(--ink-2)"
            >
              Denunciar
            </ReportButton>
          </p>
        )}
      </div>
    </div>
  );
}
