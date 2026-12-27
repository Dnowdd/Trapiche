import Image from "next/image";
import Link from "next/link";
import { loginHref } from "@/lib/links";
import { assistantEnabled } from "@/lib/assistant/config";

const card =
  "bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[18px] overflow-hidden flex flex-col";
const title =
  "m-0 text-[20px] font-bold tracking-[-0.01em] text-(--ink-2) leading-tight";
const body = "m-0 mt-2 text-[14px] leading-[1.55] text-(--ink-3)";

export default function Showcase() {
  const assistant = assistantEnabled();
  return (
    <section
      className="px-4 sm:px-8 lg:px-20"
      data-screen-label="Por dentro do app"
    >
      <div className="pb-4">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.06em] uppercase mb-1.5">
          Por dentro
        </div>
        <h2 className="m-0 text-[22px] font-bold text-(--ink-2) tracking-[-0.01em]">
          Tudo o que você lê, num lugar só
        </h2>
      </div>

      <div className="grid gap-4.5 md:grid-cols-2">
        <article className={`${card} md:col-span-2`}>
          <div className="p-6 md:px-7">
            <h3 className={title}>Uma estante que é só sua</h3>
            <p className={`${body} max-w-150`}>
              Lidos, lendo, quero ler, releituras e abandonados. Com notas,
              diário, citações e tags do seu jeito.
            </p>
          </div>
          {(["light", "dark"] as const).map((theme) => (
            <Image
              key={theme}
              src={
                theme === "light"
                  ? "/home/estante.webp"
                  : "/home/estante-escura.webp"
              }
              alt="Estante de uma leitora no Trapiche, com filtros por status e as capas dos livros lidos"
              width={1800}
              height={900}
              className={`theme-${theme}-only mt-auto w-full h-60 sm:h-auto object-cover object-bottom-left border-t border-(--rule)`}
            />
          ))}
        </article>

        <article className={`${card} ${assistant ? "" : "md:col-span-2"}`}>
          <div className="p-6 md:px-7">
            <h3 className={title}>Seu ano em livros, o ano todo</h3>
            <p className={body}>
              A retrospectiva conta livros, páginas, horas e sequências, mês a
              mês, e vira imagem para os stories.
            </p>
          </div>
          <Image
            src="/home/retrospectiva.webp"
            alt="Retrospectiva com o total de livros, páginas, horas e dias de leitura do ano"
            width={1400}
            height={438}
            className="mt-auto w-full h-56 object-cover object-left"
          />
        </article>

        {assistant && (
          <article className={card}>
            <div className="p-6 md:px-7">
              <h3 className={title}>Prático, seu assistente de leitura</h3>
              <p className={body}>
                Pergunte o que ler depois ou como anda a sua meta. Ele só olha a
                sua conta se você deixar, e só muda algo se você confirmar.
              </p>
            </div>
            <Image
              src="/home/pratico.webp"
              alt="Caixa de conversa do Prático com sugestões de perguntas sobre leitura"
              width={1200}
              height={518}
              className="mt-auto w-full h-56 object-cover object-left-top"
            />
          </article>
        )}

        <article className="md:col-span-2 rounded-[18px] bg-(--yellow-soft) border border-(--yellow-deep) p-6 md:px-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h3 className={title}>Já tem uma estante no Skoob ou Goodreads?</h3>
            <p className={`${body} max-w-150`}>
              Importe o arquivo CSV e traga livros, notas, resenhas e datas. As
              prateleiras viram tags.
            </p>
          </div>
          <Link
            prefetch={false}
            href={loginHref("/importar", "register")}
            className="shrink-0 self-start sm:self-auto h-11 px-5 rounded-[10px] bg-(--ink-2) text-(--yellow) text-[14px] font-semibold inline-flex items-center hover:bg-(--ink)"
          >
            Trazer minha estante
          </Link>
        </article>
      </div>
    </section>
  );
}
