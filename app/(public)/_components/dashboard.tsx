import Link from "next/link";
import HomeChallenges from "@/components/challenges/home-challenges";
import { isFounder } from "@/lib/founder";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import Voyage from "@/components/shared/voyage";
import GoalCard from "@/components/goals/goal-card";
import { greeting, type Dashboard as Data } from "@/lib/queries/dashboard";
import { todayISO } from "@/lib/dates";
import { ReadingFeature, ReadingRow } from "@/components/reading/reading-now";
import Onboarding from "./onboarding";
import RecapCard from "./recap-card";
import PraticoHome from "@/components/assistant/pratico-home";
import { assistantEnabled } from "@/lib/assistant/config";

const linkCls =
  "text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)";

export default function Dashboard({ data }: { data: Data }) {
  const { user } = data;
  const first = user.name.split(" ")[0];
  const reading = data.readingNow;
  const [main, ...others] = reading;
  const readingTotal = data.reading.READING + data.reading.REREADING;

  return (
    <section
      className="pt-8 md:pt-12 px-4 sm:px-8 lg:px-20 pb-4"
      data-screen-label="01 Painel"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 mb-6">
        <h1 className="m-0 text-[32px] sm:text-[44px] font-extrabold tracking-[-0.025em] text-(--ink) leading-[1.05]">
          {greeting()}, {first}
        </h1>
        {reading.length > 0 && (
          <div className="flex items-center gap-5 pb-1.5">
            {readingTotal > reading.length && (
              <Link
                prefetch={false}
                href={`/u/${user.handle}?tab=estante&status=${data.reading.READING ? "READING" : "REREADING"}`}
                className={linkCls}
              >
                Todas as {readingTotal} leituras
              </Link>
            )}
            <Link
              prefetch={false}
              href={`/u/${user.handle}?tab=diario`}
              className={linkCls}
            >
              Abrir diário
            </Link>
          </div>
        )}
      </div>

      {data.recap && <RecapCard recap={data.recap} handle={user.handle} />}

      {main ? (
        <div
          className={`mb-12 grid gap-8 lg:gap-12 items-center ${others.length ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}
        >
          <ReadingFeature item={main} />
          {others.length > 0 && (
            <div className="flex flex-col gap-7">
              {others.map((r) => (
                <ReadingRow key={r.book.id} item={r} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mb-12 deep rounded-[30px] px-6 py-8 sm:px-10 sm:py-10 text-(--cream)">
          <h2 className="m-0 text-[24px] sm:text-[28px] font-bold leading-tight">
            {data.shelfCount > 0
              ? "Seu barco está parado"
              : "Sua estante está vazia"}
          </h2>
          <p className="m-0 mt-2 text-[16px] text-(--cream-deep) max-w-[52ch]">
            Abra um livro e marque “Lendo” para acompanhar o progresso por aqui.
          </p>
          <Link
            prefetch={false}
            href="/search"
            className="mt-5 h-11 px-5 rounded-full bg-(--yellow) text-(--ink) text-[14px] font-semibold inline-flex items-center"
          >
            Buscar livro
          </Link>
          <div className="mt-4">
            <Voyage
              percent={0}
              label="Nenhuma leitura em andamento"
              tone="deep"
              size="lg"
            />
          </div>
        </div>
      )}

      {data.onboarding && (
        <Onboarding
          steps={data.steps}
          picks={data.picks}
          shelfCount={data.shelfCount}
          handle={user.handle}
          today={todayISO()}
        />
      )}

      <div className="grid gap-12 lg:gap-14 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <div className="flex flex-col gap-12 min-w-0">
          {data.pile.length > 0 && (
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-4">
                <h2 className="m-0 text-[20px] md:text-[24px] font-bold text-(--ink)">
                  Próximos da pilha
                </h2>
                <div className="flex items-center gap-5 shrink-0">
                  <Link
                    prefetch={false}
                    href={`/u/${user.handle}?tab=estante&status=WANT&sortear=1`}
                    className={linkCls}
                  >
                    Sortear um
                  </Link>
                  <Link
                    prefetch={false}
                    href={`/u/${user.handle}?tab=estante&status=WANT`}
                    className={`${linkCls} max-sm:hidden`}
                  >
                    Ver pilha
                  </Link>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-3 sm:gap-x-4 gap-y-6">
                {data.pile.map(({ book }) => (
                  <Link
                    prefetch={false}
                    key={book.id}
                    href={`/book/${book.id}`}
                    aria-label={book.title}
                    className="group block min-w-0 transition-transform duration-200 ease-out hover:-translate-y-1.5"
                  >
                    <CoverMorph id={book.id}>
                      <BookCover
                        book={book}
                        size="md"
                        style={{ width: "100%", aspectRatio: "2/3" }}
                      />
                    </CoverMorph>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {assistantEnabled() && <PraticoHome />}
          {data.loans.length > 0 && (
            <div>
              <h2 className="m-0 mb-2 text-[20px] md:text-[24px] font-bold text-(--ink)">
                Fora da sua estante
              </h2>
              <ul className="m-0 p-0 list-none divide-y divide-(--rule)">
                {data.loans.map((l) => (
                  <li key={l.id}>
                    <Link
                      prefetch={false}
                      href={`/book/${l.book.id}#emprestimo`}
                      className="flex items-center gap-3 py-2.5 group"
                    >
                      <BookCover
                        book={l.book}
                        size="sm"
                        style={{ width: 30, height: 45, flexShrink: 0 }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold text-(--ink-2) truncate group-hover:underline">
                          {l.book.title}
                        </span>
                        <span
                          className={`block text-[12px] ${l.overdue ? "text-(--danger)" : "text-(--ink-4)"}`}
                        >
                          com {l.person} há {l.days}{" "}
                          {l.days === 1 ? "dia" : "dias"}
                          {l.overdue ? ", passou da data" : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-10">
          <GoalCard goal={data.goal} isOwner handle={user.handle} />
          <HomeChallenges
            items={data.challenges}
            tags={data.tags}
            founder={isFounder(data.user.createdAt)}
          />
        </aside>
      </div>
    </section>
  );
}
