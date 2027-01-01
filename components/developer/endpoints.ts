import { FORMATS, LANGUAGES } from "@/lib/challenges";
import { appUrl } from "@/lib/emails/layout";
import { DEFAULT_PER_PAGE, MAX_PER_PAGE } from "@/lib/api/limits";
import { MAX_PAGE } from "@/lib/page-number";
import { TAG_COLORS } from "@/lib/tags";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export const PAGINATION = [
  ["page", `Página, de 1 a ${MAX_PAGE.toLocaleString("pt-BR")}. Padrão 1.`],
  [
    "per_page",
    `Itens por página, de 1 a ${MAX_PER_PAGE}. Padrão ${DEFAULT_PER_PAGE}.`,
  ],
] as const;

export const READS: {
  path: string;
  title: string;
  description: string;
  params?: (readonly [string, string])[];
  paginated?: boolean;
}[] = [
  {
    path: "/me",
    title: "Sua conta",
    description:
      "Nome, @, bio, cidade, foto, privacidade do perfil, notificações por e-mail e quantos livros você tem em cada status.",
  },
  {
    path: "/shelf",
    title: "Estante",
    description:
      "Os livros da sua estante com status, curtida, favorito e tags. pageCount é o total de páginas que vale para você; dentro de book, é o do registro do livro.",
    params: [
      [
        "status",
        "WANT, READING, READ, ABANDONED, REREADING. Aceita vários: status=READ,READING.",
      ],
      ["q", "Busca no título (ou autor exato). Até 100 caracteres."],
      ["liked", "true ou false."],
      ["favorite", "true ou false."],
      ["tag", "Id de uma tag sua (veja /tags)."],
      ["sort", "updated (padrão), added ou title."],
    ],
    paginated: true,
  },
  {
    path: "/shelf/{bookId}",
    title: "Um livro da estante",
    description:
      "O mesmo que a estante traz, mais o formato (format) e o progresso: progressPercent no e-book, audioPosition e audioLength em minutos no audiolivro, e progress, a porcentagem lida.",
  },
  {
    path: "/shelf/{bookId}/sessions",
    title: "Registros de leitura",
    description:
      "Cada vez que você registrou leitura desse livro: data, minutos, páginas lidas, onde parou (pageEnd ou percentEnd), formato e nota. O id serve para editar ou apagar em /sessions/{id}.",
    paginated: true,
  },
  {
    path: "/readings",
    title: "Leituras",
    description:
      "Cada leitura (inclusive releituras) com início e fim. Datas podem ser só o ano (2024) ou o mês (2024-05).",
    params: [
      ["status", "ACTIVE, FINISHED ou ABANDONED. Aceita vários."],
      ["year", "Leituras terminadas nesse ano. Ex.: 2026."],
    ],
    paginated: true,
  },
  {
    path: "/reviews/{bookId}",
    title: "Sua resenha",
    description:
      "Nota, texto e aviso de spoiler da sua resenha, de qualquer edição do livro. Sem resenha, data vem null.",
  },
  {
    path: "/quotes",
    title: "Citações",
    description: "Os trechos que você guardou, com página, nota e livro.",
    params: [
      ["book", "Só as citações de um livro (id do livro)."],
      ["private", "true ou false."],
    ],
    paginated: true,
  },
  {
    path: "/quotes/{id}",
    title: "Uma citação",
    description: "Uma citação sua.",
  },
  {
    path: "/tags",
    title: "Tags",
    description:
      "Suas prateleiras personalizadas, com a cor, se são privadas e quantos livros têm.",
  },
  {
    path: "/lists",
    title: "Suas listas",
    description: "As listas que você criou ou das quais participa.",
    params: [["visibility", "PUBLIC, PRIVATE ou SHARED. Aceita vários."]],
    paginated: true,
  },
  {
    path: "/lists/{id}",
    title: "Uma lista",
    description:
      "Detalhes de uma lista pública ou de uma lista da qual você participa.",
  },
  {
    path: "/lists/{id}/items",
    title: "Livros de uma lista",
    description:
      "Os livros de uma lista que você pode ver, com quem adicionou (addedBy, null se a conta não existe mais).",
    paginated: true,
  },
  {
    path: "/loans",
    title: "Empréstimos",
    description:
      "Livros que você emprestou: com quem, desde quando, prazo, devolução e se está atrasado.",
    params: [
      ["open", "true (só os que não voltaram) ou false (só os devolvidos)."],
    ],
    paginated: true,
  },
  {
    path: "/loans/{id}",
    title: "Um empréstimo",
    description: "Um empréstimo seu.",
  },
  {
    path: "/challenges",
    title: "Desafios",
    description:
      "Seus desafios de leitura com meta, período e progresso calculado. Nos desafios “Temporada”, de um autor, não há prazo: endsAt vem null.",
  },
  {
    path: "/goals/{year}",
    title: "Meta do ano",
    description:
      "A meta de livros do ano (target, null se não houver) e quantos você já terminou (done).",
  },
];

export const WRITES: {
  methods: Exclude<Method, "GET">[];
  path: string;
  body: string;
}[] = [
  {
    methods: ["PATCH"],
    path: "/me",
    body: "name, handle, bio, city, privacy { … }, notifications { monthlyDigest, inactivityReminder }. Mande só o que muda.",
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}",
    body: "status: WANT, READING ou REREADING; startedAt opcional (AAAA, AAAA-MM ou AAAA-MM-DD).",
  },
  {
    methods: ["DELETE"],
    path: "/shelf/{bookId}",
    body: "Tira o livro da estante e apaga as leituras dele. A nota sem texto também é apagada, a não ser que outra edição esteja na estante. Resenha escrita continua.",
  },
  {
    methods: ["POST"],
    path: "/shelf/{bookId}/finish",
    body: "startedAt, finishedAt (AAAA, AAAA-MM ou AAAA-MM-DD), rating (0,5 a 5), review, spoiler. Tudo opcional, mas review exige rating.",
  },
  {
    methods: ["POST"],
    path: "/shelf/{bookId}/abandon",
    body: "page (obrigatório), reason, wantsToReturn (padrão true).",
  },
  {
    methods: ["POST"],
    path: "/shelf/{bookId}/sessions",
    body: "date (AAAA, AAAA-MM ou AAAA-MM-DD), minutes e, conforme o formato: pageEnd (físico), percentEnd (e-book) ou audioPosition em minutos (audiolivro). note e pageCount opcionais. O livro precisa estar em leitura.",
  },
  {
    methods: ["PATCH"],
    path: "/sessions/{id}",
    body: 'date, minutes, note e pageEnd, percentEnd ou audioPosition. Mande só o que muda; note null ou "" apaga a nota.',
  },
  {
    methods: ["DELETE"],
    path: "/sessions/{id}",
    body: "Apaga o registro e refaz a conta das páginas.",
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}/progress",
    body: 'currentPage (físico), percent (e-book) ou audioPosition (audiolivro, em minutos). startedAt, audioLength (minutos) e pageCount opcionais: sem startedAt ou audioLength, fica o que estava salvo; null ou "" limpa. pageCount corrige o total de páginas só na sua estante; mande o total do registro para voltar a ele.',
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}/format",
    body: "format: PRINT, EBOOK ou AUDIO; audioLength (minutos) opcional. O progresso é convertido.",
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}/like",
    body: "liked: true ou false.",
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}/favorite",
    body: "favorite: true ou false (até 5 favoritos).",
  },
  {
    methods: ["PUT"],
    path: "/shelf/{bookId}/tags",
    body: "tagIds: lista com os ids das tags do livro. Substitui as que estavam.",
  },
  {
    methods: ["PUT"],
    path: "/reviews/{bookId}",
    body: 'rating (0,5 a 5, obrigatório); text e spoiler opcionais: sem eles, fica o que estava salvo. text null ou "" apaga o texto e mantém a nota.',
  },
  {
    methods: ["DELETE"],
    path: "/reviews/{bookId}",
    body: "Apaga a nota e o texto.",
  },
  {
    methods: ["POST"],
    path: "/quotes",
    body: "bookId, text; page, note e private opcionais.",
  },
  {
    methods: ["PATCH", "DELETE"],
    path: "/quotes/{id}",
    body: "text, page, note, private. Mande só o que muda; page e note aceitam null para limpar.",
  },
  {
    methods: ["POST"],
    path: "/tags",
    body: "name; color (da paleta abaixo) e private opcionais. Se você já tem uma tag com esse nome, devolve ela sem mudar nada.",
  },
  {
    methods: ["PATCH", "DELETE"],
    path: "/tags/{id}",
    body: "name, color (da paleta abaixo), private. Mande só o que muda.",
  },
  {
    methods: ["POST"],
    path: "/lists",
    body: "title; note e visibility (PUBLIC, PRIVATE, SHARED) opcionais. Sem visibility, a lista é pública.",
  },
  {
    methods: ["PATCH", "DELETE"],
    path: "/lists/{id}",
    body: "title, note, visibility. Só quem criou.",
  },
  { methods: ["POST"], path: "/lists/{id}/items", body: "bookId." },
  {
    methods: ["DELETE"],
    path: "/lists/{id}/items/{bookId}",
    body: "Tira o livro da lista.",
  },
  {
    methods: ["POST"],
    path: "/loans",
    body: "bookId, person; lentAt (padrão: hoje), dueAt (AAAA-MM-DD) e note opcionais.",
  },
  {
    methods: ["PATCH", "DELETE"],
    path: "/loans/{id}",
    body: "person, lentAt, dueAt, note. Mande só o que muda; dueAt e note aceitam null para limpar.",
  },
  {
    methods: ["POST"],
    path: "/loans/{id}/return",
    body: "returnedAt opcional (padrão: hoje).",
  },
  {
    methods: ["POST"],
    path: "/challenges",
    body: `title, target (1 a 500), startsAt e endsAt (AAAA-MM-DD, ignorados nos desafios “Temporada”), kind: ANY, LONG, SHORT, TAG, AUTHOR, LANGUAGE ou FORMAT. Os quatro últimos pedem value: o id da tag, o nome do autor, o idioma (${Object.keys(LANGUAGES).join(", ")}) ou o formato (${Object.keys(FORMATS).join(", ")}).`,
  },
  {
    methods: ["DELETE"],
    path: "/challenges/{id}",
    body: "Apaga o desafio.",
  },
  {
    methods: ["PUT"],
    path: "/goals/{year}",
    body: "target: número de livros (1 a 1.000), ou null para apagar a meta. Vale para o ano passado, este e o próximo.",
  },
];

export const ERRORS = [
  ["400", "invalid_parameter, invalid_json"],
  ["401", "missing_api_key, invalid_api_key"],
  ["403", "insufficient_scope, forbidden"],
  ["404", "not_found"],
  ["413", "payload_too_large"],
  ["422", "invalid_request"],
  ["429", "rate_limited"],
  ["500", "internal_error"],
  ["503", "catalog_unavailable"],
] as const;

export const SHELF_EXAMPLE = {
  data: [
    {
      status: "READ",
      statusChangedAt: "2026-10-20T14:02:11.000Z",
      addedAt: "2026-09-01T10:00:00.000Z",
      liked: true,
      favoritePosition: 1,
      currentPage: 176,
      pageCount: 176,
      tags: [
        {
          id: "cm2x8k1zq0001",
          name: "clube do livro",
          color: TAG_COLORS[1],
        },
      ],
      book: {
        id: "OL7353617M",
        source: "open_library",
        title: "Vidas Secas",
        authors: ["Graciliano Ramos"],
        isbn13: "9788501021051",
        isbn10: "8501021059",
        pageCount: 176,
        publisher: "Record",
        publishedDate: "2002",
        coverUrl: "https://covers.openlibrary.org/b/id/1234567-L.jpg",
        url: appUrl("/book/OL7353617M"),
      },
    },
  ],
  pagination: { page: 1, perPage: 20, totalPages: 3, totalItems: 47 },
};
