import { cacheLife } from "next/cache";
import Link from "next/link";
import ListCard from "@/components/lists/list-card";
import SeeAll from "@/components/shared/see-all";
import { SCROLL_ROW } from "@/components/shared/book-row";
import { getHomeLists } from "@/lib/queries/home";
import { ANY_MEMBER } from "@/lib/photos";
import { HOME_TAG, listTag, readerTag, tagWith } from "@/lib/cache-tags";
import { cn } from "@/lib/utils";

type HomeLists = Awaited<ReturnType<typeof getHomeLists>>;

const Lists = async ({
  invite = true,
  members = false,
}: {
  invite?: boolean;
  members?: boolean;
}) => {
  "use cache";
  cacheLife("hours");
  const lists = await getHomeLists(
    undefined,
    null,
    members ? ANY_MEMBER : null,
  );
  tagWith([
    HOME_TAG,
    ...lists.flatMap((l) => [listTag(l.id), readerTag(l.byHandle)]),
  ]);
  return <ListsSection lists={lists} invite={invite} />;
};

export async function ReaderLists({ viewerId }: { viewerId: string }) {
  return (
    <ListsSection lists={await getHomeLists(undefined, viewerId)} invite />
  );
}

function ListsSection({
  lists,
  invite,
}: {
  lists: HomeLists;
  invite: boolean;
}) {
  if (!lists.length && !invite) return null;

  return (
    <section className="px-4 sm:px-8 lg:px-20" data-screen-label="04 Listas">
      <div className="flex items-baseline justify-between gap-4 pb-4">
        <h2 className="m-0 text-[22px] font-bold text-(--ink-2) tracking-[-0.01em]">
          Listas do Trapiche
        </h2>
        {lists.length > 0 && <SeeAll href="/listas">Ver todas</SeeAll>}
      </div>

      {lists.length === 0 ? (
        <div className="bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[18px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[16px] font-bold text-(--ink)">
              Ainda não tem listas públicas por aqui
            </div>
            <p className="m-0 mt-1 text-[13px] text-(--ink-3)">
              Junte livros por tema, clima ou ocasião e compartilhe com quem
              quiser.
            </p>
          </div>
          <Link
            prefetch={false}
            href="/profile?tab=listas"
            className="shrink-0 self-start sm:self-auto h-10 px-4 rounded-[10px] bg-(--yellow) border border-(--yellow-deep) text-(--ink) text-[13px] font-semibold inline-flex items-center hover:bg-(--yellow-deep)"
          >
            Criar a primeira lista
          </Link>
        </div>
      ) : (
        <div
          className={cn(
            SCROLL_ROW,
            "gap-4.5 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:mx-0 sm:px-0 sm:overflow-visible",
          )}
        >
          {lists.map((l) => (
            <ListCard
              key={l.id}
              list={l}
              className="max-sm:w-66 max-sm:shrink-0 snap-start"
            />
          ))}

          <Link
            prefetch={false}
            href="/profile?tab=listas"
            className="max-sm:w-44 max-sm:shrink-0 snap-start rounded-[18px] flex flex-col items-center justify-center text-center gap-2 min-h-62 border-[1.5px] border-dashed border-[rgba(var(--ink-rgb),0.25)] transition-[background,border-color] duration-180 hover:bg-(--yellow-soft) hover:border-(--ink-3)"
          >
            <span className="text-[32px] font-light text-(--ink-3) leading-none">
              +
            </span>
            <span className="text-[13px] text-(--ink-3) font-medium">
              Criar sua lista
            </span>
          </Link>
        </div>
      )}
    </section>
  );
}

export default Lists;
