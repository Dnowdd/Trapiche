import { SUPPORT_EMAIL } from "../contact";
import { appUrl, escapeHtml as e, type EmailContent } from "./layout";

const hello = (name: string) => `Olá, ${e(name.split(" ")[0] || name)}`;

export function verificationEmail(v: {
  name: string;
  handle: string;
  url: string;
}): EmailContent {
  return {
    subject: "Confirme seu e-mail no Trapiche",
    preheader:
      "Confirme seu e-mail para ativar sua conta no Trapiche. O link expira em 24 horas.",
    eyebrow: "Confirmação<br />de e-mail",
    title: "Falta só um passo pra atracar.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — que bom ter você por aqui. Confirme seu e-mail pra ativar a conta <strong style="color:#433e12">@${e(v.handle)}</strong> e começar a montar suas estantes.`,
      },
      { kind: "button", label: "Confirmar meu e-mail", url: v.url },
      {
        kind: "note",
        title: "Este link expira em 24 horas.",
        body: "Se ele expirar, é só entrar de novo que mandamos outro.",
      },
      { kind: "divider" },
      {
        kind: "small",
        html: "Não criou uma conta no Trapiche? Pode ignorar este e-mail — nada acontece sem a confirmação.",
      },
    ],
  };
}

export function newEmailVerification(v: {
  name: string;
  email: string;
  url: string;
}): EmailContent {
  return {
    subject: "Confirme seu novo e-mail no Trapiche",
    preheader: "Confirme o novo endereço para concluir a troca de e-mail.",
    eyebrow: "Troca<br />de e-mail",
    title: "Confirme seu novo endereço.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — este é o novo e-mail da sua conta no Trapiche: <strong style="color:#433e12">${e(v.email)}</strong>. Confirme pra concluir a troca.`,
      },
      { kind: "button", label: "Confirmar novo e-mail", url: v.url },
      {
        kind: "note",
        title: "Este link expira em 24 horas.",
        body: "Até você confirmar, a conta continua usando o e-mail antigo.",
      },
      { kind: "divider" },
      {
        kind: "small",
        html: "Não pediu essa troca? Ignore este e-mail e, por segurança, troque sua senha.",
      },
    ],
  };
}

export function changeEmailConfirmation(v: {
  name: string;
  newEmail: string;
  url: string;
}): EmailContent {
  return {
    subject: "Você pediu para trocar seu e-mail no Trapiche",
    preheader: `Confirme a troca do e-mail da sua conta para ${v.newEmail}.`,
    eyebrow: "Troca<br />de e-mail",
    title: "Vamos trocar seu e-mail?",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — recebemos um pedido pra trocar o e-mail da sua conta para <strong style="color:#433e12">${e(v.newEmail)}</strong>. Se foi você, aprove abaixo e depois confirme o novo endereço.`,
      },
      { kind: "button", label: "Aprovar a troca", url: v.url },
      {
        kind: "note",
        title: "Não foi você?",
        body: "Não toque no botão. Seu e-mail continua o mesmo — e vale trocar sua senha.",
      },
    ],
  };
}

export function passwordResetEmail(v: {
  name: string;
  handle: string;
  url: string;
}): EmailContent {
  return {
    subject: "Redefina sua senha no Trapiche",
    preheader:
      "Use o link para criar uma senha nova. Ele expira em 30 minutos.",
    eyebrow: "Recuperação<br />de acesso",
    title: "Vamos criar uma senha nova.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — recebemos um pedido para redefinir a senha da sua conta no Trapiche <strong style="color:#433e12">(@${e(v.handle)})</strong>. É só tocar no botão abaixo e escolher uma nova. Suas estantes continuam exatamente onde você parou.`,
      },
      { kind: "button", label: "Redefinir minha senha", url: v.url },
      {
        kind: "note",
        title: "Este link expira em 30 minutos.",
        body: "Por segurança, ele só pode ser usado uma vez.",
      },
      { kind: "divider" },
      {
        kind: "small",
        html: "Não foi você que pediu isso? Pode ignorar este e-mail com tranquilidade — sua senha atual continua valendo e nada muda.",
      },
    ],
  };
}

export function passwordChangedEmail(v: { name: string }): EmailContent {
  return {
    subject: "Sua senha do Trapiche foi alterada",
    preheader: "A senha da sua conta acabou de ser alterada.",
    eyebrow: "Segurança<br />da conta",
    title: "Sua senha foi alterada.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — só avisando que a senha da sua conta no Trapiche acabou de ser alterada.`,
      },
      {
        kind: "note",
        title: "Foi você? Então está tudo certo.",
        body: "Não precisa fazer mais nada.",
      },
      { kind: "divider" },
      {
        kind: "small",
        html: `Não reconhece essa mudança? <a href="${appUrl("/auth?mode=forgot")}" style="color:#433e12;font-weight:600">Redefina sua senha</a> agora e fale com a gente pelo <a href="${appUrl("/suporte")}" style="color:#433e12;font-weight:600">suporte</a>.`,
      },
    ],
    quote: false,
  };
}

export function accountSuspendedEmail(v: { name: string }): EmailContent {
  return {
    subject: "Sua conta no Trapiche foi suspensa",
    preheader: "Sua conta e o que você publicou saíram do ar.",
    eyebrow: "Aviso da<br />moderação",
    title: "Sua conta foi suspensa.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — a moderação suspendeu sua conta por desrespeitar os <a href="${appUrl("/termos")}" style="color:#433e12;font-weight:600">Termos de uso</a>. Você não consegue entrar, e seu perfil, suas resenhas, comentários, citações e listas não aparecem mais para ninguém.`,
      },
      {
        kind: "note",
        title: "Nada foi apagado.",
        body: "Se a suspensão for desfeita, tudo volta como estava.",
      },
      { kind: "divider" },
      {
        kind: "small",
        html: `Acha que foi um engano, ou quer uma cópia ou a exclusão dos seus dados? Escreva para <a href="mailto:${SUPPORT_EMAIL}" style="color:#433e12;font-weight:600">${SUPPORT_EMAIL}</a>.`,
      },
    ],
    quote: false,
  };
}

export function supportReplyEmail(v: {
  name: string;
  number: number;
  subject: string;
  excerpt: string;
  url: string;
}): EmailContent {
  const excerpt =
    v.excerpt.length > 600
      ? `${v.excerpt.slice(0, 600).trimEnd()}…`
      : v.excerpt;
  return {
    subject: `Respondemos seu ticket #${v.number}`,
    preheader: excerpt.slice(0, 120),
    eyebrow: `Suporte<br />ticket #${v.number}`,
    title: "Chegou resposta no seu ticket.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — a equipe do Trapiche respondeu o seu ticket <strong style="color:#433e12">“${e(v.subject)}”</strong>:`,
      },
      { kind: "quote", text: e(excerpt), by: "Suporte do Trapiche" },
      {
        kind: "button",
        label: "Ver a conversa",
        url: v.url,
        fallback: false,
      },
      { kind: "divider" },
      {
        kind: "small",
        html: "Responda pelo site, na página do ticket — respostas a este e-mail não chegam até a equipe.",
      },
    ],
    quote: false,
  };
}

export function adminAlertEmail(v: {
  name: string;
  subject: string;
  title: string;
  intro: string;
  excerpt: string;
  url: string;
}): EmailContent {
  const excerpt =
    v.excerpt.length > 300
      ? `${v.excerpt.slice(0, 300).trimEnd()}…`
      : v.excerpt;
  return {
    subject: v.subject,
    preheader: excerpt.slice(0, 120),
    eyebrow: "Equipe<br />do Trapiche",
    title: v.title,
    blocks: [
      { kind: "text", html: `${hello(v.name)} — ${e(v.intro)}` },
      { kind: "quote", text: e(excerpt), by: "Leitor do Trapiche" },
      {
        kind: "button",
        label: "Abrir no painel",
        url: v.url,
        fallback: false,
      },
      { kind: "divider" },
      {
        kind: "small",
        html: "Você recebe este aviso porque administra o Trapiche.",
      },
    ],
    quote: false,
  };
}

export function monthlyDigestEmail(v: {
  name: string;
  label: string;
  books: {
    title: string;
    author: string;
    url: string;
    rating: number | null;
  }[];
  pages: number;
  hours: number;
  readingDays: number;
  retroUrl: string;
  unsubscribeUrl: string;
}): EmailContent {
  const n = v.books.length;
  const fmt = (x: number) => x.toLocaleString("pt-BR");
  return {
    subject:
      n > 0
        ? `Seu ${v.label} em livros: ${n} ${n === 1 ? "livro terminado" : "livros terminados"}`
        : `Seu ${v.label} em livros`,
    preheader:
      n > 0
        ? `${fmt(v.pages)} páginas, ${fmt(v.hours)}h de leitura e ${n} ${n === 1 ? "livro" : "livros"} na estante de lidos.`
        : `${fmt(v.pages)} páginas lidas em ${v.readingDays} dias de leitura.`,
    eyebrow: `Resumo<br />do mês`,
    title: `Seu ${e(v.label)} em livros.`,
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — aqui vai o que ficou registrado no seu diário no mês passado.`,
      },
      {
        kind: "stats",
        items: [
          { value: fmt(n), label: n === 1 ? "livro" : "livros" },
          { value: fmt(v.pages), label: "páginas" },
          { value: `${fmt(v.hours)}h`, label: "de leitura" },
        ],
      },
      ...(n > 0
        ? [
            {
              kind: "list" as const,
              items: v.books.slice(0, 8).map((b) => ({
                title: b.title,
                url: b.url,
                detail: [
                  b.author,
                  b.rating ? `${b.rating.toLocaleString("pt-BR")} ★` : null,
                ]
                  .filter(Boolean)
                  .join(" · "),
              })),
            },
          ]
        : []),
      {
        kind: "button",
        label: "Ver minha retrospectiva",
        url: v.retroUrl,
        fallback: false,
      },
    ],
    unsubscribe: { url: v.unsubscribeUrl, label: "Resumo do mês" },
  };
}

export function readingReminderEmail(v: {
  name: string;
  days: number;
  books: { title: string; progress: number | null; url: string }[];
  unsubscribeUrl: string;
}): EmailContent {
  const first = v.books[0];
  return {
    subject: `Como vai ${first.title}?`,
    preheader: `Faz ${v.days} dias que você não registra leitura. Que tal umas páginas hoje?`,
    eyebrow: "Lembrete<br />de leitura",
    title: "Seu livro está esperando na mesa de cabeceira.",
    blocks: [
      {
        kind: "text",
        html: `${hello(v.name)} — faz <strong style="color:#433e12">${v.days} dias</strong> que você não registra leitura. Sem pressão: às vezes dez páginas antes de dormir já mudam o dia.`,
      },
      {
        kind: "list",
        items: v.books.slice(0, 3).map((b) => ({
          title: b.title,
          url: b.url,
          detail: b.progress != null ? `${b.progress}% lido` : "em andamento",
        })),
      },
      {
        kind: "button",
        label: "Registrar a leitura de hoje",
        url: first.url,
        fallback: false,
      },
      {
        kind: "small",
        html: "Mandamos no máximo um lembrete a cada duas semanas.",
      },
    ],
    quote: true,
    unsubscribe: { url: v.unsubscribeUrl, label: "Lembrete de leitura" },
  };
}
