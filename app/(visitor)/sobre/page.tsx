import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/app/(public)/_components/legal/legal-page";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { loginHref } from "@/lib/links";
import { aboutJsonLd, breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";

const title = "O que é o Trapiche";
const description =
  "O Trapiche é um diário de leituras gratuito e em português. Veja o que dá para fazer, de onde vem o nome e como trazer sua estante do Skoob ou do Goodreads.";

export const metadata: Metadata = {
  title: { absolute: "O que é o Trapiche, o diário de leituras" },
  description,
  alternates: { canonical: "/sobre" },
};

export default function AboutPage() {
  return (
    <LegalPage title={title}>
      <JsonLd
        data={[
          aboutJsonLd({ name: title, description, path: "/sobre" }),
          breadcrumbJsonLd([
            { name: SITE_NAME, path: "/" },
            { name: "Sobre", path: "/sobre" },
          ]),
        ]}
      />
      <p>
        O Trapiche é um diário de leituras em português. Você registra o que
        está lendo, guarda datas, notas, citações e resenhas, e encontra tudo
        depois num lugar só. É gratuito, não tem anúncios e não é uma rede
        social: não há feed nem seguidores.
      </p>

      <h2>O que dá para fazer</h2>
      <ul>
        <li>montar sua estante com o que leu, está lendo e quer ler;</li>
        <li>acompanhar o progresso de cada leitura, página por página;</li>
        <li>escrever resenhas e dar notas aos livros;</li>
        <li>guardar as citações que marcaram você;</li>
        <li>
          criar listas de livros, só suas, públicas ou feitas com outras
          pessoas;
        </li>
        <li>definir uma meta de leitura e rever o seu ano na retrospectiva;</li>
        <li>anotar para quem você emprestou cada livro.</li>
      </ul>

      <h2>Por que o nome Trapiche</h2>
      <p>
        No Brasil, trapiche é a construção de madeira à beira da água onde os
        barcos atracam e a carga embarca e desembarca. É num trapiche abandonado
        de Salvador que dormem os meninos de <em>Capitães da Areia</em>, de
        Jorge Amado. Aqui, quem atraca são os livros.
      </p>

      <h2>Já uso o Skoob ou o Goodreads. Dá para trazer minha estante?</h2>
      <p>
        Dá. O Trapiche importa sua biblioteca do Skoob, do Goodreads ou de uma
        planilha CSV, com os livros, as notas, as resenhas e as datas.{" "}
        <Link prefetch={false} href={loginHref("/importar", "register")}>
          Trazer minha estante
        </Link>
        .
      </p>

      <h2>Quem vê o que eu registro?</h2>
      <p>
        Você decide. O perfil pode ser público ou privado, e dá para esconder
        partes dele. Você também pode baixar uma cópia dos seus dados ou excluir
        a conta quando quiser. Os detalhes estão na{" "}
        <Link prefetch={false} href="/privacidade">
          Política de Privacidade
        </Link>
        .
      </p>

      <h2>De onde vêm os nomes das cidades?</h2>
      <p>
        As sugestões de cidade no perfil usam os municípios do{" "}
        <a href="https://www.ibge.gov.br/">IBGE</a> e, fora do Brasil, os dados
        do <a href="https://www.geonames.org/">GeoNames</a>, com licença{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br">
          CC BY 4.0
        </a>
        .
      </p>

      <h2>Contato</h2>
      <p>
        Dúvidas, sugestões e imprensa:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>

      <p className="mt-8!">
        <Link
          prefetch={false}
          href="/auth?mode=register"
          className="cta inline-flex h-11 items-center rounded-full px-5 text-[14px] font-semibold no-underline!"
        >
          Criar minha conta
        </Link>
      </p>
    </LegalPage>
  );
}
