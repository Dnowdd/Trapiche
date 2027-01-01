import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { loginHref } from "@/lib/links";
import Harbor, { Woodcut } from "./_components/harbor";
import { aboutJsonLd, breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";

const title = "O que é o Trapiche";
const description =
  "O Trapiche é um diário de leituras gratuito e em português. Veja o que dá para fazer, de onde vem o nome e como trazer sua estante do Skoob ou do Goodreads.";

export const metadata: Metadata = {
  title: { absolute: "O que é o Trapiche, o diário de leituras" },
  description,
  alternates: { canonical: "/sobre" },
};

const FEATURES = [
  ["Estante", "o que você leu, está lendo e quer ler"],
  ["Progresso", "cada leitura, página por página"],
  ["Resenhas", "com nota, e com aviso de spoiler quando precisa"],
  ["Citações", "os trechos que marcaram você"],
  ["Listas", "só suas, públicas ou feitas com outras pessoas"],
  ["Metas", "quantos livros no ano, e a retrospectiva no fim"],
  ["Empréstimos", "para quem foi cada livro, e quando volta"],
];

function Question({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-12 gap-y-2 border-t border-[rgba(var(--ink-rgb),0.14)] py-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <h2 className="m-0 text-[20px] font-bold leading-tight text-(--ink) text-balance">
        {title}
      </h2>
      <p className="m-0 max-w-[62ch] text-[16px] leading-[1.7] text-(--ink-2) [&_a]:underline [&_a]:underline-offset-2">
        {children}
      </p>
    </section>
  );
}

export default function AboutPage() {
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={[
          aboutJsonLd({ name: title, description, path: "/sobre" }),
          breadcrumbJsonLd([
            { name: SITE_NAME, path: "/" },
            { name: "Sobre", path: "/sobre" },
          ]),
        ]}
      />
      <article className="px-3 pt-3 pb-14 sm:px-8 sm:pt-8 lg:px-15 md:pb-20">
        <header className="dawn relative overflow-hidden rounded-[22px] md:rounded-[30px] px-5 pt-8 pb-60 sm:px-12 sm:pt-13 sm:pb-76">
          <h1 className="m-0 text-[40px] sm:text-[64px] font-extrabold leading-none tracking-[-0.03em] text-balance">
            {title}
          </h1>
          <p className="m-0 mt-5 max-w-[54ch] text-[16px] sm:text-[18px] leading-[1.6] text-pretty">
            Um diário de leituras em português. Você registra o que está lendo,
            guarda datas, notas, citações e resenhas, e encontra tudo depois num
            lugar só. É gratuito, não tem anúncios e não é uma rede social: não
            há feed nem seguidores.
          </p>
          <Harbor />
        </header>

        <div className="px-2 sm:px-4">
          <section className="mt-14 md:mt-20 grid items-center gap-x-16 gap-y-10 md:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <h2 className="m-0 text-[28px] sm:text-[36px] font-extrabold leading-[1.05] tracking-[-0.02em] text-(--ink) text-balance">
                Por que o nome Trapiche
              </h2>
              <p className="m-0 mt-4 max-w-[58ch] text-[16px] sm:text-[18px] leading-[1.65] text-(--ink-2) text-pretty">
                No Brasil, trapiche é a construção de madeira à beira da água
                onde os barcos atracam e a carga embarca e desembarca. É num
                trapiche abandonado de Salvador que dormem os meninos de{" "}
                <em>Capitães da Areia</em>, de Jorge Amado. Aqui, quem atraca
                são os livros.
              </p>
            </div>
            <Woodcut className="w-52 sm:w-60 max-md:mx-auto md:mr-8" />
          </section>

          <section className="mt-14 md:mt-20">
            <h2 className="m-0 text-[28px] sm:text-[36px] font-extrabold leading-[1.05] tracking-[-0.02em] text-(--ink)">
              O que dá para fazer
            </h2>
            <dl className="m-0 mt-5 grid gap-x-16 md:grid-cols-2">
              {FEATURES.map(([name, what]) => (
                <div
                  key={name}
                  className="border-b border-[rgba(var(--ink-rgb),0.14)] py-4"
                >
                  <dt className="font-display text-[20px] font-bold text-(--ink)">
                    {name}
                  </dt>
                  <dd className="m-0 mt-0.5 text-[16px] leading-normal text-(--ink-3)">
                    {what}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="mt-14 md:mt-20">
            <Question title="Já uso o Skoob ou o Goodreads. Dá para trazer minha estante?">
              Dá. O Trapiche importa sua biblioteca do Skoob, do Goodreads ou de
              uma planilha CSV, com os livros, as notas, as resenhas e as datas.{" "}
              <Link prefetch={false} href={loginHref("/importar", "register")}>
                Trazer minha estante
              </Link>
              .
            </Question>
            <Question title="Quem vê o que eu registro?">
              Você decide. O perfil pode ser público ou privado, e dá para
              esconder partes dele. Você também pode baixar uma cópia dos seus
              dados ou excluir a conta quando quiser. Os detalhes estão na{" "}
              <Link prefetch={false} href="/privacidade">
                Política de Privacidade
              </Link>
              .
            </Question>
            <Question title="De onde vêm os nomes das cidades?">
              As sugestões de cidade no perfil usam os municípios do{" "}
              <a href="https://www.ibge.gov.br/">IBGE</a> e, fora do Brasil, os
              dados do <a href="https://www.geonames.org/">GeoNames</a>, com
              licença{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br">
                CC BY 4.0
              </a>
              .
            </Question>
            <Question title="Como falar com a gente?">
              Dúvidas, sugestões e imprensa:{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
            </Question>
          </div>

          <p className="m-0 mt-6">
            <Link
              prefetch={false}
              href="/auth?mode=register"
              className="cta inline-flex h-12 items-center rounded-full px-6 text-[16px] font-semibold"
            >
              Criar minha conta
            </Link>
          </p>
        </div>
      </article>
    </div>
  );
}
