import type { ReactNode } from "react";
import Link from "next/link";
import { getSession } from "@/lib/session";

const primary =
  "h-11 px-5 rounded-[12px] bg-(--ink-2) text-(--yellow) text-[14px] font-semibold inline-flex items-center justify-center cursor-pointer hover:bg-(--ink)";
const secondary =
  "h-11 px-5 rounded-[12px] border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) text-[14px] font-semibold inline-flex items-center justify-center hover:bg-(--yellow-soft)";

export const EMAIL_LABEL: Record<string, string> = {
  digest: "o resumo do mês",
  reminder: "os lembretes de leitura",
};

export function NoticeShell({ children }: { children: ReactNode }) {
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="max-w-140 mx-auto px-6 py-20 md:py-28 text-center">
        {children}
      </div>
    </div>
  );
}

export function Notice({
  icon,
  title,
  text,
  children,
}: {
  icon: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <>
      <div
        aria-hidden
        className="mx-auto size-14 rounded-full bg-(--ink-2) text-(--yellow) flex items-center justify-center text-[24px]"
      >
        {icon}
      </div>
      <h1 className="m-0 mt-6 text-[28px] md:text-[34px] font-extrabold tracking-[-0.025em] text-(--ink) leading-tight">
        {title}
      </h1>
      <p className="m-0 mt-3 text-[15px] leading-[1.6] text-(--ink-3)">
        {text}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </>
  );
}

export function HomeLink({ label = "Ir para o início" }: { label?: string }) {
  return (
    <Link prefetch={false} href="/" className={secondary}>
      {label}
    </Link>
  );
}

export async function PreferencesLink() {
  const session = await getSession();
  return (
    <Link
      prefetch={false}
      href={
        session ? `/u/${session.user.handle as string}?editar=emails` : "/auth"
      }
      className={primary}
    >
      {session ? "Ver minhas preferências" : "Entrar"}
    </Link>
  );
}

export function InvalidLink() {
  return (
    <Notice
      icon="!"
      title="Esse link não funcionou."
      text="O link de descadastro está incompleto. Você pode mudar suas preferências direto no seu perfil."
    >
      <PreferencesLink />
      <HomeLink />
    </Notice>
  );
}
