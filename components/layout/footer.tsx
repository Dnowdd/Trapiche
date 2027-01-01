import Link from "next/link";
import { cacheLife } from "next/cache";
import { today } from "@/lib/dates";
import { SUPPORT_EMAIL } from "@/lib/contact";
import Logo from "@/components/shared/logo";

async function Year() {
  "use cache";
  cacheLife("days");
  return today().getUTCFullYear();
}

const Footer = () => {
  return (
    <footer
      className="bg-(--yellow) pt-12 md:pt-16 px-4 sm:px-8 lg:px-18.75 pb-9 flex flex-col gap-8"
      data-screen-label="09 Footer"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div>
          <Link
            prefetch={false}
            href="/"
            className="inline-flex text-(--ink-2)"
          >
            <Logo className="text-[28px]" />
          </Link>
          <p className="m-0 mt-2 text-[14px] text-(--ink-3) max-w-80 leading-normal">
            Um diário para guardar cada livro que passa por você. Feito no
            Brasil, por quem também perde a hora lendo.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-3 text-[14px] font-medium text-(--ink-2)">
          <Link
            prefetch={false}
            href="/sobre"
            className="hover:underline underline-offset-[3px]"
          >
            Sobre
          </Link>
          <Link
            prefetch={false}
            href="/#como-funciona"
            className="hover:underline underline-offset-[3px]"
          >
            Como funciona
          </Link>
          <Link
            prefetch={false}
            href="/#populares"
            className="hover:underline underline-offset-[3px]"
          >
            Populares
          </Link>
          <Link
            prefetch={false}
            href="/temas"
            className="hover:underline underline-offset-[3px]"
          >
            Temas
          </Link>
          <Link
            prefetch={false}
            href="/listas"
            className="hover:underline underline-offset-[3px]"
          >
            Listas
          </Link>
          <Link
            prefetch={false}
            href="/desafios"
            className="hover:underline underline-offset-[3px]"
          >
            Desafios
          </Link>
          <Link
            prefetch={false}
            href="/skoob"
            className="hover:underline underline-offset-[3px]"
          >
            Vir do Skoob
          </Link>
          <Link
            prefetch={false}
            href="/suporte"
            className="hover:underline underline-offset-[3px]"
          >
            Suporte
          </Link>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="hover:underline underline-offset-[3px]"
          >
            Contato
          </a>
        </nav>
      </div>
      <div className="h-px bg-(--yellow-deep)" />
      <div className="flex flex-col sm:flex-row gap-3 justify-between sm:items-center tabular-nums text-[13px] text-(--ink-3)">
        <span>
          © <Year /> Trapiche
        </span>
        <div className="flex flex-wrap items-center gap-5">
          <Link prefetch={false} href="/termos" className="hover:text-(--ink)">
            Termos
          </Link>
          <Link
            prefetch={false}
            href="/privacidade"
            className="hover:text-(--ink)"
          >
            Privacidade
          </Link>
          <Link
            prefetch={false}
            href="/excluir-conta"
            className="hover:text-(--ink)"
          >
            Excluir conta
          </Link>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
