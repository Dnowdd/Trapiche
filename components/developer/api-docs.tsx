import { appUrl } from "@/lib/emails/layout";
import { MAX_PER_PAGE, RATE_PER_DAY, RATE_PER_MINUTE } from "@/lib/api/limits";
import { TAG_COLORS } from "@/lib/tags";
import CopyButton from "./copy-button";
import { ERRORS, PAGINATION, READS, SHELF_EXAMPLE, WRITES } from "./endpoints";

function Code({ children, copy }: { children: string; copy?: boolean }) {
  return (
    <div className="relative">
      <pre className="m-0 overflow-x-auto rounded-xl bg-(--ink-2) text-(--cream) p-4 text-[13px] leading-[1.55] font-mono">
        {children}
      </pre>
      {copy && (
        <CopyButton
          value={children}
          className="absolute top-2.5 right-2.5 bg-(--cream) border-transparent"
        />
      )}
    </div>
  );
}

const h2 = "m-0 mt-10 mb-3 text-[18px] font-bold text-(--ink)";
const p = "m-0 mb-3 text-[14px] text-(--ink-3) leading-[1.6]";
const inline =
  "font-mono text-[13px] bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-2) px-1.5 py-0.5 rounded";

export default function ApiDocs() {
  const base = appUrl("/api/v1");
  return (
    <section>
      <h2 className={h2}>Como usar</h2>
      <p className={p}>
        As rotas ficam em <code className={inline}>{base}</code>. Mande a chave
        no cabeçalho <code className={inline}>Authorization</code>:
      </p>
      <Code copy>{`curl "${base}/shelf?status=READ&per_page=10" \\
  -H "Authorization: Bearer trp_live_SUA_CHAVE"`}</Code>

      <h2 className={h2}>Paginação</h2>
      <p className={p}>
        Rotas que devolvem listas aceitam{" "}
        {PAGINATION.map(([name], i) => (
          <span key={name}>
            <code className={inline}>{name}</code>
            {i === 0 ? " e " : ""}
          </span>
        ))}{" "}
        e sempre respondem com <code className={inline}>pagination</code>: a
        página atual, itens por página, total de páginas e total de registros.
      </p>
      <Code>{JSON.stringify(SHELF_EXAMPLE, null, 2)}</Code>

      <h2 className={h2}>Leitura</h2>
      <p className={p}>
        Qualquer chave ativa pode usar estas rotas, só com os seus dados e as
        listas que você pode ver.
      </p>
      <div className="flex flex-col gap-3">
        {READS.map((e) => (
          <div
            key={e.path}
            className="rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) p-4 sm:p-5"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-[12px] font-bold bg-(--ink-2) text-(--yellow) px-2 py-0.5 rounded">
                GET
              </span>
              <code className="font-mono text-[14px] font-semibold text-(--ink)">
                /api/v1{e.path}
              </code>
              <span className="text-[14px] text-(--ink-4)">· {e.title}</span>
            </div>
            <p className="m-0 mt-2 text-[14px] text-(--ink-3)">
              {e.description}
            </p>
            {(e.params || e.paginated) && (
              <dl className="m-0 mt-3 grid gap-1.5 text-[13px]">
                {[...(e.params ?? []), ...(e.paginated ? PAGINATION : [])].map(
                  ([name, desc]) => (
                    <div key={name} className="flex gap-3">
                      <dt className="font-mono text-(--ink-2) w-22 shrink-0">
                        {name}
                      </dt>
                      <dd className="m-0 text-(--ink-3)">{desc}</dd>
                    </div>
                  ),
                )}
              </dl>
            )}
          </div>
        ))}
      </div>

      <h2 className={h2}>Escrita</h2>
      <p className={p}>
        Rotas que mudam dados só aceitam chaves criadas com{" "}
        <strong>Permitir escrita</strong>. Envie JSON no corpo com{" "}
        <code className={inline}>Content-Type: application/json</code>. As
        regras são as mesmas do site, e os erros de validação voltam com{" "}
        <code className={inline}>422</code> e a mensagem em português. Use{" "}
        <code className={inline}>GET /api/books/search?q=</code> para achar o{" "}
        <code className={inline}>bookId</code>.
      </p>
      <Code copy>{`curl -X PUT "${base}/shelf/OL7353617M" \\
  -H "Authorization: Bearer trp_live_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{"status":"READING"}'`}</Code>
      <div className="mt-3 rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) divide-y divide-(--rule)">
        {WRITES.map((w) => (
          <div
            key={`${w.methods} ${w.path}`}
            className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 px-4 py-3"
          >
            <span className="shrink-0 sm:w-36 font-mono text-[12px] font-bold text-(--ink-2)">
              {w.methods.join(", ")}
            </span>
            <code className="shrink-0 sm:w-64 font-mono text-[13px] font-semibold text-(--ink) break-all">
              {w.path}
            </code>
            <span className="text-[13px] text-(--ink-3)">{w.body}</span>
          </div>
        ))}
      </div>

      <h2 className={h2}>Cores das tags</h2>
      <p className={p}>
        <code className={inline}>color</code> aceita só estas cores. Sem ela, a
        tag nasce com a primeira.
      </p>
      <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
        {TAG_COLORS.map((color) => (
          <li
            key={color}
            className="flex items-center gap-2 rounded-lg border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) px-2.5 py-1.5 font-mono text-[13px] text-(--ink-2)"
          >
            <span
              aria-hidden
              className="size-3.5 rounded-full"
              style={{ background: color }}
            />
            {color}
          </li>
        ))}
      </ul>

      <h2 className={h2}>Limites</h2>
      <p className={p}>
        Cada chave pode fazer {RATE_PER_MINUTE} requisições por minuto e{" "}
        {RATE_PER_DAY.toLocaleString("pt-BR")} por dia. As respostas trazem{" "}
        <code className={inline}>X-RateLimit-Limit</code>,{" "}
        <code className={inline}>X-RateLimit-Remaining</code> e{" "}
        <code className={inline}>X-RateLimit-Reset</code>. Passou do limite, a
        resposta é <code className={inline}>429</code> com{" "}
        <code className={inline}>Retry-After</code>.
      </p>

      <h2 className={h2}>Erros</h2>
      <p className={p}>Erros vêm sempre neste formato:</p>
      <Code>{`{ "error": { "code": "invalid_parameter", "message": "per_page: use de 1 a ${MAX_PER_PAGE}." } }`}</Code>
      <dl className="m-0 mt-3 grid gap-1.5 text-[13px]">
        {ERRORS.map(([status, codes]) => (
          <div key={status} className="flex gap-3">
            <dt className="font-mono text-(--ink-2) w-12 shrink-0">{status}</dt>
            <dd className="m-0 font-mono text-(--ink-3)">{codes}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-3 text-[14px] text-(--ink-3) leading-[1.6]">
        <code className={inline}>catalog_unavailable</code> quer dizer que a
        Open Library ou o Google Books está fora do ar: nada foi salvo, tente de
        novo em alguns minutos. Uma rota que existe, chamada com um método que
        ela não aceita, responde <code className={inline}>405</code> sem corpo.
      </p>

      <h2 className={h2}>Dados dos livros</h2>
      <p className={p}>
        Cada livro diz de onde veio em <code className={inline}>source</code>.
        Livros da Open Library trazem editora, data e capa. Livros da Câmara
        Brasileira do Livro (
        <code className={inline}>source: &quot;cbl&quot;</code>) trazem editora
        e data, sem capa. Livros que vieram do ISBNdb (
        <code className={inline}>source: &quot;isbndb&quot;</code>) ou do Google
        Books trazem só título, autores, ISBN e páginas, por causa dos termos de
        uso dessas fontes. Livros cadastrados por leitores vêm com{" "}
        <code className={inline}>source: &quot;reader&quot;</code>, trazem
        editora e data e nunca têm capa. Ao exibir, cite a fonte e o Trapiche.
      </p>
    </section>
  );
}
