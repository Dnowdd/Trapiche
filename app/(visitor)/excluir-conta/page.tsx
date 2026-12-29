import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/app/(public)/_components/legal/legal-page";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Excluir a conta do Trapiche",
  description:
    "Como excluir sua conta do Trapiche pelo app ou pelo site, o que é apagado e o que é mantido.",
  alternates: { canonical: "/excluir-conta" },
};

export default function DeleteAccountPage() {
  return (
    <LegalPage
      title="Excluir a conta do Trapiche"
      updated="29 de dezembro de 2026"
    >
      <p>
        Você pode excluir sua conta do Trapiche quando quiser, pelo site ou pelo
        app para Android. A exclusão é imediata e não dá para desfazer.
      </p>
      <p className="mt-6!">
        <Link
          prefetch={false}
          href="/profile?editar=excluir"
          className="cta inline-flex h-11 items-center rounded-full px-5 text-[14px] font-semibold no-underline!"
        >
          Excluir minha conta
        </Link>
      </p>
      <p className="text-[14px] text-(--ink-4)">
        Se você não estiver conectado, pedimos para entrar primeiro. Nada é
        apagado antes de você digitar o seu @ e confirmar.
      </p>

      <h2>Pelo app</h2>
      <ol>
        <li>Abra o Trapiche e entre na sua conta.</li>
        <li>Vá em “Configurações → Excluir minha conta”.</li>
        <li>Digite o seu @ e confirme.</li>
      </ol>

      <h2>Pelo site</h2>
      <ol>
        <li>Entre na sua conta e abra o seu perfil.</li>
        <li>Vá em “Editar perfil → Conta → Excluir minha conta”.</li>
        <li>Digite o seu @ e confirme.</li>
      </ol>
      <p>
        Se quiser guardar uma cópia, baixe seus dados antes, na mesma tela do
        site.
      </p>

      <h2>O que é apagado na hora</h2>
      <ul>
        <li>nome, e-mail, senha, foto, bio, cidade e sessões abertas;</li>
        <li>
          estante, leituras, diário, notas, metas, desafios, empréstimos, tags e
          importações;
        </li>
        <li>
          resenhas, citações, comentários e curtidas, inclusive os comentários e
          as curtidas que outras pessoas deixaram nas suas resenhas;
        </li>
        <li>
          as listas que você criou, que também somem para quem participava
          delas;
        </li>
        <li>
          conversas com o Prático, denúncias das respostas dele, bloqueios,
          notificações, chaves de API e tickets de suporte com os anexos.
        </li>
      </ul>

      <h2>O que é mantido, por que e por quanto tempo</h2>
      <ul>
        <li>
          <strong>Livros que você cadastrou:</strong> continuam no catálogo, sem
          ligação com você e sem prazo, porque outros leitores podem estar
          usando.
        </li>
        <li>
          <strong>Livros que você adicionou a listas de outras pessoas:</strong>{" "}
          continuam na lista enquanto ela existir, sem o seu nome.
        </li>
        <li>
          <strong>Denúncias que você fez sobre outros leitores:</strong> ficam
          para a moderação enquanto o conteúdo denunciado existir, sem o seu
          nome, com o motivo e o detalhe que você escreveu.
        </li>
        <li>
          <strong>Cópias de segurança do banco:</strong> podem manter seus dados
          por poucos dias, até serem sobrescritas.
        </li>
        <li>
          <strong>Relatórios de erro (Sentry):</strong> expiram em até 90 dias.
          Servem para corrigir falhas.
        </li>
        <li>
          <strong>Mensagens ao Prático na OpenAI:</strong> podem ficar com ela
          por até 30 dias, para monitorar abuso.
        </li>
      </ul>
      <p>
        Mais detalhes na{" "}
        <Link prefetch={false} href="/privacidade">
          Política de Privacidade
        </Link>
        .
      </p>

      <h2>Perdeu o acesso?</h2>
      <p>
        Tente primeiro{" "}
        <Link prefetch={false} href="/auth?mode=forgot">
          criar uma senha nova
        </Link>
        ; funciona também para quem entrava com o Google. Se não der certo,
        escreva para <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, de
        preferência do e-mail da conta, com o seu @. Respondemos em até 15 dias.
      </p>
    </LegalPage>
  );
}
