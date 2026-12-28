import { cacheLife } from "next/cache";
import { type CSSProperties } from "react";
import Avatar from "@/components/shared/avatar";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import { getHomeLists } from "@/lib/queries/home";
import { listTag, readerTag, tagWith } from "@/lib/cache-tags";

const STACK_BASE: CSSProperties = {
  position: "absolute",
  width: 90,
  height: 130,
  bottom: 14,
  borderRadius: 3,
  boxShadow: "0 10px 16px -8px rgba(var(--shadow-rgb),0.45)",
};

const STACK_POSITIONS: CSSProperties[] = [
  {
    ...STACK_BASE,
    left: "26%",
    transform: "translateX(-50%) rotate(-7deg)",
    zIndex: 1,
  },
  { ...STACK_BASE, left: "50%", transform: "translateX(-50%)", zIndex: 3 },
  {
    ...STACK_BASE,
    left: "74%",
    transform: "translateX(-50%) rotate(7deg)",
    zIndex: 2,
  },
];

const Lists = async ({ invite = true }: { invite?: boolean }) => {
  "use cache";
  cacheLife("hours");
  const lists = await getHomeLists(3);
  tagWith(lists.flatMap((l) => [listTag(l.id), readerTag(l.byHandle)]));

  if (!lists.length && !invite) return null;

  return (
    <section className="px-4 sm:px-8 lg:px-20" data-screen-label="04 Listas">
      <div className="pb-5">
        <h2 className="m-0 text-[24px] md:text-[28px] font-bold text-(--ink)">
          Listas do Trapiche
        </h2>
      </div>

      {lists.length === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[16px] font-bold text-(--ink)">
              Ainda não tem listas públicas por aqui
            </div>
            <p className="m-0 mt-1 text-[14px] text-(--ink-3)">
              Junte livros por tema, clima ou ocasião e compartilhe com quem
              quiser.
            </p>
          </div>
          <Link
            prefetch={false}
            href="/profile?tab=listas"
            className="shrink-0 self-start sm:self-auto h-10 px-4 rounded-full bg-(--yellow) border border-(--yellow-deep) text-(--ink) text-[14px] font-semibold inline-flex items-center hover:bg-(--yellow-deep)"
          >
            Criar a primeira lista
          </Link>
        </div>
      ) : (
        <div className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
          {lists.map((l) => (
            <Link
              prefetch={false}
              href={`/lists/${l.id}`}
              className="group flex flex-col"
              key={l.id}
            >
              <div className="h-44 relative bg-(--yellow-soft) rounded-[22px] overflow-hidden">
                <div className="absolute inset-0 transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
                  {l.books.map((b, j) => (
                    <BookCover
                      key={b.id}
                      book={b}
                      size="sm"
                      sizes="90px"
                      style={STACK_POSITIONS[j]}
                    />
                  ))}
                </div>
              </div>
              <h3 className="m-0 mt-3.5 text-[18px] font-bold text-(--ink) leading-tight text-balance group-hover:underline">
                {l.title}
              </h3>
              <div className="mt-2 flex items-center gap-1.5 text-[13px] text-(--ink-4) tabular-nums">
                <Avatar
                  name={l.byName}
                  image={l.byImage}
                  size={18}
                  className="border border-(--ink-3)"
                />
                <span>
                  {l.by}, {l.count} {l.count === 1 ? "livro" : "livros"}
                  {l.followers > 0 &&
                    `, ${l.followers} ${l.followers === 1 ? "seguidor" : "seguidores"}`}
                </span>
              </div>
            </Link>
          ))}

          <Link
            prefetch={false}
            href="/profile?tab=listas"
            className="rounded-[22px] flex flex-col items-center justify-center text-center gap-2 h-44 border-[1.5px] border-dashed border-[rgba(var(--ink-rgb),0.25)] transition-[background,border-color] duration-180 hover:bg-(--yellow-soft) hover:border-(--ink-3)"
          >
            <span className="text-[16px] text-(--ink-2) font-semibold">
              Criar sua lista
            </span>
          </Link>
        </div>
      )}
    </section>
  );
};

export default Lists;
