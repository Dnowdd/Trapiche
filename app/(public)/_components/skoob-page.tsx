import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus } from "lucide-react";
import ListLoader from "@/components/import/list-loader";
import Question from "@/components/shared/question";
import { breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";

const title = "Como exportar a estante do Skoob";
const description =
  "O Skoob não tem botão de exportar. Veja como levar seus livros e suas notas para o Trapiche, de graça: cole uma lista ou envie um arquivo.";

export const skoobMetadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/skoob" },
  openGraph: { title, description, url: "/skoob" },
};

const STEPS = [
  {
    title: "Instale uma extensão que exporta a estante",
    body: (
      <>
        Procure por “Skoob” na{" "}
        <a
          href="https://chromewebstore.google.com/search/skoob"
          target="_blank"
          rel="noopener noreferrer"
        >
          loja de extensões do Chrome
        </a>
        . Elas são feitas por outras pessoas, então leia as avaliações e as
        permissões antes de instalar.
      </>
    ),
  },
  {
    title: "Abra o Skoob e rode a extensão",
    body: "Entre na sua conta pelo site do Skoob, como sempre. A extensão lê a estante e salva um arquivo no computador.",
  },
  {
    title: "Confira se o arquivo é CSV",
    body: "Se ele terminar em .xlsx, abra no Excel ou no Google Planilhas e salve como CSV.",
  },
];

const CARGO: [string, boolean, string | true][] = [
  ["Título e autor", true, true],
  ["Lidos, lendo, quero ler e abandonados", true, true],
  ["Nota em estrelas", true, true],
  ["Data de leitura", false, "se estiver no arquivo"],
  ["Resenhas", false, "se estiverem no arquivo"],
  ["Etiquetas, que viram tags", false, "se estiverem no arquivo"],
];

function Cell({ value }: { value: boolean | string }) {
  if (typeof value === "string") return value;
  const Icon = value ? Check : Minus;
  return (
    <>
      <Icon
        size={20}
        strokeWidth={2.4}
        aria-hidden
        className={value ? "text-(--sea)" : "text-(--ink-5)"}
      />
      <span className="sr-only">{value ? "Vem junto" : "Não vem"}</span>
    </>
  );
}

const heading =
  "m-0 text-[28px] sm:text-[36px] font-extrabold leading-[1.05] tracking-[-0.02em] text-(--ink) text-balance";

export default function SkoobView({ importHref }: { importHref: string }) {
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={breadcrumbJsonLd([
          { name: SITE_NAME, path: "/" },
          { name: "Sair do Skoob", path: "/skoob" },
        ])}
      />
      <div className="px-3 pt-3 pb-14 sm:px-8 sm:pt-8 md:pb-20 lg:px-15">
        <ListLoader importHref={importHref}>
          <h1 className="m-0 text-[40px] sm:text-[64px] font-extrabold leading-none tracking-[-0.03em] text-balance">
            Traga sua estante do Skoob
          </h1>
          <p className="m-0 mt-5 max-w-[46ch] text-[16px] sm:text-[18px] leading-[1.6] text-pretty">
            O Skoob não tem um botão de exportar. Cole aqui a lista dos seus
            livros, e cada um embarca para a estante certa, com a nota que você
            deu.
          </p>
        </ListLoader>

        <div className="px-2 sm:px-4">
          <section className="mt-14 md:mt-20 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h2 className={heading}>Muitos livros? Traga um arquivo</h2>
              <p className="m-0 mt-4 max-w-[48ch] text-[16px] sm:text-[18px] leading-[1.65] text-(--ink-2) text-pretty">
                Uma extensão de navegador lê a sua estante e salva tudo de uma
                vez. Só funciona no computador.
              </p>
              <p className="m-0 mt-4 max-w-[48ch] text-[16px] leading-[1.65] text-(--ink-3) text-pretty">
                Nunca digite a senha do Skoob em outro site. O Trapiche não pede
                essa senha, e uma extensão também não precisa dela.
              </p>
            </div>
            <ol className="m-0 flex list-none flex-col gap-7 p-0">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4 sm:gap-5">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--yellow) font-display text-[18px] font-bold text-(--ink)"
                  >
                    {i + 1}
                  </span>
                  <div className="pt-1.5">
                    <h3 className="m-0 text-[20px] font-bold leading-tight text-(--ink)">
                      {step.title}
                    </h3>
                    <p className="m-0 mt-1.5 max-w-[56ch] text-[16px] leading-[1.6] text-(--ink-3) [&_a]:underline [&_a]:underline-offset-2">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
              <li className="sm:pl-15">
                <Link
                  prefetch={false}
                  href={importHref}
                  className="cta inline-flex h-12 items-center rounded-full px-6 text-[16px] font-semibold"
                >
                  Enviar meu arquivo
                </Link>
              </li>
            </ol>
          </section>

          <section className="mt-14 md:mt-20">
            <h2 className={heading}>O que vem junto</h2>
            <table className="mt-5 w-full border-collapse text-left text-[15px] sm:text-[16px] text-(--ink-2) [&_td]:py-4 [&_td]:pr-3 [&_th]:py-4 [&_th]:pr-4 [&_tr]:border-b [&_tr]:border-[rgba(var(--ink-rgb),0.14)]">
              <thead className="text-(--ink-3)">
                <tr>
                  <th scope="col" className="w-1/2 font-semibold">
                    Da sua estante
                  </th>
                  <th scope="col" className="font-semibold">
                    Lista colada
                  </th>
                  <th scope="col" className="font-semibold">
                    Arquivo
                  </th>
                </tr>
              </thead>
              <tbody>
                {CARGO.map(([what, list, file]) => (
                  <tr key={what}>
                    <th scope="row" className="font-medium text-(--ink)">
                      {what}
                    </th>
                    <td>
                      <Cell value={list} />
                    </td>
                    <td>
                      <Cell value={file} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="mt-14 md:mt-20">
            <Question title="Minha estante no Skoob some?">
              Não. O Trapiche só lê o que você cola ou envia, e sua conta no
              Skoob continua igual. Dá para usar os dois enquanto decide.
            </Question>
            <Question title="E se um livro não for encontrado?">
              No fim da importação aparece a lista dos que faltaram. Dá para
              tentar de novo ou cadastrar o livro você mesmo.
            </Question>
            <Question title="Já tenho livros no Trapiche. Vai duplicar?">
              Não. Os livros que já estão na sua estante ficam como estão.
            </Question>
            <Question title="E quem vem do Goodreads?">
              Lá o botão existe. Em <em>My Books</em>, abra{" "}
              <em>Import and export</em>, clique em <em>Export Library</em> e{" "}
              <Link prefetch={false} href={importHref}>
                envie o CSV aqui
              </Link>
              .
            </Question>
            <Question title="Quanto custa?">
              Nada. O Trapiche é gratuito e não tem anúncios. Também não tem
              ligação com o Skoob: esta página só ajuda quem quer trazer os
              livros.
            </Question>
          </div>
        </div>
      </div>
    </div>
  );
}
