import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import { fmtRating } from "@/components/shared/stars";
import type { getInicio, ProfileData } from "@/lib/queries/profile";
import FavoritesEditor from "./favorites-editor";
import Card from "./card";
import CoverMorph from "@/components/shared/cover-morph";
import { ReadingRow } from "@/components/reading/reading-now";
import { profileHref } from "./filters";
import SpoilerText from "@/components/shared/spoiler-text";
import GoalCard from "@/components/goals/goal-card";
import ChallengesCard from "@/components/goals/challenges-card";
import type { ChallengeItem } from "@/lib/queries/challenges";
import type { GoalData } from "@/lib/queries/stats";

type Data = Awaited<ReturnType<typeof getInicio>>;
type ActivityItem = Data["activity"][number];

function verb(a: ActivityItem) {
  const book = a.book && (
    <Link
      prefetch={false}
      href={`/book/${a.book.id}`}
      className="hover:underline"
    >
      <strong>{a.book.title}</strong>
    </Link>
  );
  const list = a.list && (
    <Link
      prefetch={false}
      href={`/lists/${a.list.id}`}
      className="hover:underline"
    >
      <strong>{a.list.title}</strong>
    </Link>
  );
  switch (a.kind) {
    case "REVIEW":
      return (
        <>
          Avaliou {book} com <strong>{fmtRating(a.rating ?? 0)} ★</strong>
        </>
      );
    case "FINISHED":
      return (
        <>
          Terminou {book}
          {a.days != null && (
            <>
              {" "}
              em{" "}
              <strong>
                {a.days} {a.days === 1 ? "dia" : "dias"}
              </strong>
            </>
          )}
        </>
      );
    case "STARTED":
      return <>Começou a ler {book}</>;
    case "ABANDONED":
      return <>Abandonou {book}</>;
    case "ADDED_TO_SHELF":
      return (
        <>
          Adicionou {book} à lista <strong>{a.text ?? "Quero ler"}</strong>
        </>
      );
    case "ADDED_TO_LIST":
      return (
        <>
          Adicionou {book} à lista {list}
        </>
      );
    case "LIST_CREATED":
      return (
        <>
          Criou a lista {list}
          {a.list && a.list.count > 0 && (
            <>
              {" "}
              com {a.list.count} {a.list.count === 1 ? "livro" : "livros"}
            </>
          )}
        </>
      );
  }
}

function ActivityRow({ a }: { a: ActivityItem }) {
  const quote = a.kind === "REVIEW" || a.kind === "ABANDONED" ? a.text : null;
  return (
    <div className="flex gap-3 sm:gap-4 py-3.5 border-b border-(--rule) items-start last:border-b-0">
      <div className="hidden sm:block w-22.5 shrink-0 tabular-nums text-[12px] text-(--ink-4) pt-2">
        {a.when}
      </div>
      {a.book ? (
        <Link prefetch={false} href={`/book/${a.book.id}`} className="shrink-0">
          <BookCover
            book={a.book}
            size="sm"
            style={{ width: 40, height: 60, borderRadius: 3 }}
          />
        </Link>
      ) : (
        <div className="shrink-0 w-10 h-15" />
      )}
      <div className="flex-1 min-w-0 pt-1">
        <div className="text-[16px] text-(--ink-3) [&_strong]:text-(--ink) [&_strong]:font-semibold">
          {verb(a)}
        </div>
        <div className="sm:hidden mt-0.5 tabular-nums text-[12px] text-(--ink-4) ">
          {a.when}
        </div>
        {quote && (
          <SpoilerText
            spoiler={a.spoiler}
            className="m-0 mt-1.5 font-display text-[16px] text-(--ink-2) leading-[1.45] font-medium"
          >
            {quote}
          </SpoilerText>
        )}
      </div>
    </div>
  );
}

const linkCls =
  "text-[13px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)";

const SHELF_ROWS = [
  { id: "READ", label: "Lidos" },
  { id: "READING", label: "Lendo" },
  { id: "WANT", label: "Quero ler" },
  { id: "REREADING", label: "Relendo" },
  { id: "ABANDONED", label: "Abandonados" },
] as const;

function ShelfCard({
  shelf,
  handle,
  visitante,
}: {
  shelf: NonNullable<ProfileData["shelf"]>;
  handle: string;
  visitante?: string;
}) {
  const max = Math.max(1, ...Object.values(shelf));
  return (
    <Card title="Na estante">
      <div className="flex flex-col gap-1 -mx-2">
        {SHELF_ROWS.map((r) => (
          <Link
            prefetch={false}
            key={r.id}
            href={profileHref(handle, {
              tab: "estante",
              status: r.id,
              visitante,
            })}
            scroll={false}
            className="group grid grid-cols-[92px_1fr_32px] items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-(--yellow-soft)"
          >
            <span className="text-[14px] text-(--ink-3) group-hover:text-(--ink-2)">
              {r.label}
            </span>
            <span className="h-2 rounded-full bg-(--sea)/12 overflow-hidden">
              <span
                className="block h-full rounded-full bg-(--sea)"
                style={{ width: `${(shelf[r.id] / max) * 100}%` }}
              />
            </span>
            <span className="text-right text-[14px] font-semibold text-(--ink-2) tabular-nums">
              {shelf[r.id]}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function ActivityCard({
  data,
  handle,
  page,
  visitante,
}: {
  data: Data;
  handle: string;
  page: number;
  visitante?: string;
}) {
  const full = page > 0;
  return (
    <Card
      title={full ? "Histórico completo" : "Atividade recente"}
      action={
        full ? (
          <Link
            prefetch={false}
            href={profileHref(handle, { tab: "inicio", visitante })}
            scroll={false}
            className={linkCls}
          >
            Voltar
          </Link>
        ) : data.hasMoreActivity ? (
          <Link
            prefetch={false}
            href={profileHref(handle, {
              tab: "inicio",
              historico: 1,
              visitante,
            })}
            scroll={false}
            className={linkCls}
          >
            Histórico completo
          </Link>
        ) : null
      }
    >
      {data.activity.length === 0 ? (
        <p className="m-0 text-[14px] text-(--ink-4)">Nada por aqui ainda.</p>
      ) : (
        <div className="flex flex-col relative">
          {data.activity.map((a) => (
            <ActivityRow key={a.id} a={a} />
          ))}
        </div>
      )}
      {full && data.hasMoreActivity && (
        <Link
          prefetch={false}
          href={profileHref(handle, {
            tab: "inicio",
            historico: page + 1,
            visitante,
          })}
          scroll={false}
          className="mt-4 self-start inline-flex h-9 items-center px-4 rounded-full border border-[rgba(var(--ink-rgb),0.18)] text-[14px] font-medium text-(--ink-2) hover:bg-(--yellow-soft)"
        >
          Carregar mais
        </Link>
      )}
    </Card>
  );
}

export default function InicioTab({
  data,
  goal,
  shelf,
  handle,
  isOwner,
  page,
  sections,
  challenges = [],
  tags = [],
  openGoal = false,
  preview,
}: {
  preview: boolean;
  challenges?: ChallengeItem[];
  tags?: { id: string; name: string }[];
  data: Data;
  goal: GoalData | null;
  sections: ProfileData["access"]["sections"];
  shelf: NonNullable<ProfileData["shelf"]>;
  handle: string;
  isOwner: boolean;
  page: number;
  openGoal?: boolean;
}) {
  const visitante = preview ? "1" : undefined;
  if (page > 0)
    return (
      <ActivityCard
        data={data}
        handle={handle}
        page={page}
        visitante={visitante}
      />
    );

  const showGoal =
    sections.goal && goal && (isOwner || goal.target != null || goal.done > 0);
  const shelfTotal = Object.values(shelf).reduce((a, n) => a + n, 0);
  const readingTotal = shelf.READING + shelf.REREADING;
  const shelfHref = (status: string) =>
    profileHref(handle, { tab: "estante", status, visitante });
  const show = {
    favorites: isOwner || data.favorites.length > 0,
    reading: sections.shelf && (isOwner || data.readingNow.length > 0),
    activity: sections.activity && (isOwner || data.activity.length > 0),
    shelf: sections.shelf && shelfTotal > 0,
  };

  if (!isOwner && !Object.values(show).some(Boolean) && !showGoal)
    return (
      <div className="rounded-[22px] border border-dashed border-[rgba(var(--ink-rgb),0.2)] py-16 px-6 text-center">
        <div className="text-[32px] leading-none" aria-hidden>
          ⚓
        </div>
        <div className="mt-3 text-[18px] font-bold text-(--ink)">
          @{handle} acabou de atracar
        </div>
        <p className="m-0 mt-1.5 text-[14px] text-(--ink-4) max-w-90 mx-auto">
          Ainda não tem livros na estante. Volte daqui a pouco pra ver o que
          está lendo.
        </p>
      </div>
    );

  const showChallenges = sections.goal && (isOwner || challenges.length > 0);
  const hasAside = showGoal || show.shelf || showChallenges;

  return (
    <div
      className={`grid gap-12 lg:gap-14 items-start ${hasAside ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}
    >
      <div className="flex flex-col gap-12 min-w-0">
        {show.favorites && (
          <Card
            title="Livros favoritos"
            action={
              isOwner && data.favorites.length > 0 ? (
                <FavoritesEditor favorites={data.favorites} />
              ) : null
            }
          >
            {data.favorites.length === 0 ? (
              <FavoritesEditor favorites={[]} />
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-5">
                {data.favorites.map((b) => (
                  <Link
                    prefetch={false}
                    href={`/book/${b.id}`}
                    className="group flex flex-col gap-2 min-w-0"
                    key={b.id}
                  >
                    <div className="transition-transform duration-150 group-hover:-translate-y-1">
                      <CoverMorph id={b.id}>
                        <BookCover
                          book={b}
                          size="md"
                          style={{ width: "100%", aspectRatio: "2/3" }}
                        />
                      </CoverMorph>
                    </div>
                    <div className="text-[14px] font-semibold text-(--ink-2) tracking-[-0.005em] leading-tight line-clamp-2">
                      {b.title}
                    </div>
                    <div className="text-[12px] text-(--ink-4) -mt-1 truncate">
                      {b.author}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        )}

        {show.reading && (
          <Card
            title="Lendo agora"
            action={
              <div className="flex items-center gap-4 shrink-0">
                {readingTotal > data.readingNow.length && (
                  <Link
                    prefetch={false}
                    href={shelfHref(shelf.READING ? "READING" : "REREADING")}
                    scroll={false}
                    className={linkCls}
                  >
                    Ver todos
                  </Link>
                )}
                <Link
                  prefetch={false}
                  href={shelfHref("WANT")}
                  scroll={false}
                  className={linkCls}
                >
                  Ver pilha
                </Link>
              </div>
            }
          >
            {data.readingNow.length === 0 ? (
              <p className="m-0 text-[14px] text-(--ink-4)">
                {isOwner
                  ? "Nenhuma leitura em andamento. Abra um livro e marque “Lendo”."
                  : "Nenhuma leitura em andamento."}
              </p>
            ) : (
              <div className="grid gap-7 sm:grid-cols-2 sm:gap-10">
                {data.readingNow.map((r) => (
                  <ReadingRow key={r.book.id} item={r} morph={false} />
                ))}
              </div>
            )}
          </Card>
        )}

        {show.activity && (
          <ActivityCard
            data={data}
            handle={handle}
            page={0}
            visitante={visitante}
          />
        )}
      </div>

      {hasAside && (
        <aside className="flex flex-col gap-10 lg:sticky lg:top-6">
          {showGoal && (
            <GoalCard
              goal={goal}
              isOwner={isOwner}
              handle={handle}
              autoOpen={openGoal}
            />
          )}
          {showChallenges && (
            <ChallengesCard items={challenges} isOwner={isOwner} tags={tags} />
          )}
          {show.shelf && (
            <ShelfCard shelf={shelf} handle={handle} visitante={visitante} />
          )}
        </aside>
      )}
    </div>
  );
}
