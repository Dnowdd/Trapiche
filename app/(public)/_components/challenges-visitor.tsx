import type { Metadata } from "next";
import Link from "next/link";
import TemplateCard from "@/components/challenges/template-card";
import TemplateGroups from "@/components/challenges/template-groups";
import TrophyDemo from "@/components/challenges/trophy-demo";
import { SeaBack, SeaFront } from "@/components/shared/sea";
import { TEMPLATES } from "@/lib/challenges";
import { loginHref } from "@/lib/links";
import { breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";

const title = "Desafios de leitura";
const description = `${TEMPLATES.length} desafios de leitura com troféus de bronze, prata e ouro: um livro por mês, calhamaços, autores brasileiros e mais. Escolha um e comece hoje.`;

export const challengesMetadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/desafios" },
  openGraph: { title, description, url: "/desafios" },
};

const NOTES = [
  [
    "Conta sozinho",
    "Terminou um livro? Marque como lido, e o troféu sobe um pedaço.",
  ],
  [
    "No seu fôlego",
    "Cada desafio tem três dificuldades, e cada uma vale um metal.",
  ],
  [
    "Fica no perfil",
    "Mostre seus troféus para quem visita, ou guarde só para você.",
  ],
];

const start = (next: string) => loginHref(next, "register");

export default function ChallengesVisitor() {
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={breadcrumbJsonLd([
          { name: SITE_NAME, path: "/" },
          { name: "Desafios", path: "/desafios" },
        ])}
      />
      <div className="max-w-290 mx-auto pt-4 md:pt-8 px-3 sm:px-8 pb-12 md:pb-15">
        <header className="deep relative overflow-hidden rounded-[22px] md:rounded-[30px] px-5 sm:px-10 pt-8 sm:pt-12 pb-28 text-(--cream)">
          <div className="relative z-10 grid items-center gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
            <div>
              <h1 className="m-0 max-w-[10ch] text-[40px] sm:text-[64px] font-extrabold leading-none tracking-[-0.03em]">
                {title}
              </h1>
              <p className="m-0 mt-5 max-w-[42ch] text-[16px] sm:text-[18px] leading-[1.6] text-(--cream-deep) text-pretty">
                São {TEMPLATES.length} troféus esperando por você. Escolha um,
                comece a ler, e ele se completa a cada livro terminado.
              </p>
              <Link
                prefetch={false}
                href={start("/desafios")}
                className="mt-7 inline-flex h-12 items-center rounded-full bg-(--yellow) px-6 text-[16px] font-semibold text-(--ink)"
              >
                Criar conta e começar
              </Link>
            </div>
            <TrophyDemo />
          </div>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-16">
            <SeaBack far="h-14" near="h-10" />
            <SeaFront className="h-5" />
          </div>
        </header>

        <dl className="m-0 mt-10 grid gap-x-10 gap-y-6 px-2 sm:px-4 md:grid-cols-3">
          {NOTES.map(([name, what]) => (
            <div key={name}>
              <dt className="font-display text-[20px] font-bold text-(--ink)">
                {name}
              </dt>
              <dd className="m-0 mt-1 max-w-[40ch] text-[16px] leading-[1.55] text-(--ink-3)">
                {what}
              </dd>
            </div>
          ))}
        </dl>

        <section className="mt-12 md:mt-16">
          <h2 className="m-0 mb-4 text-[24px] md:text-[28px] font-bold text-(--ink)">
            Qual vai ser o seu primeiro?
          </h2>
          <TemplateGroups
            card={(t) => (
              <TemplateCard
                key={t.id}
                template={t}
                href={start(`/desafios?comecar=${t.id}`)}
              />
            )}
          />
        </section>

        <section className="mt-12 rounded-[22px] md:rounded-[30px] border-2 border-dashed border-[rgba(var(--ink-rgb),0.25)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h2 className="m-0 text-[22px] md:text-[24px] font-bold text-(--ink)">
              Ou invente o seu
            </h2>
            <p className="m-0 mt-1.5 max-w-[56ch] text-[15px] leading-normal text-(--ink-3)">
              Você decide quais livros contam, quantos são e até quando. É tudo
              gratuito.
            </p>
          </div>
          <Link
            prefetch={false}
            href={start("/desafios")}
            className="cta inline-flex h-12 shrink-0 items-center self-start rounded-full px-6 text-[16px] font-semibold sm:self-auto"
          >
            Criar minha conta
          </Link>
        </section>
      </div>
    </div>
  );
}
