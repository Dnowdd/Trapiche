export const REPORT_REASONS = {
  spoiler: "Spoiler sem aviso",
  offensive: "Ofensivo ou discurso de ódio",
  impersonation: "Finge ser outra pessoa",
  spam: "Spam ou propaganda",
  other: "Outro motivo",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export const BOOK_REPORT_REASONS = {
  fake: "Livro falso ou que não existe",
  isbn: "ISBN falso ou de outro livro",
  offensive: "Título, autor ou capa ofensivos",
  spam: "Spam ou propaganda",
  other: "Outro motivo",
} as const;

export type BookReportReason = keyof typeof BOOK_REPORT_REASONS;

export const ASSISTANT_REPORT_REASONS = {
  offensive: "Ofensiva ou discurso de ódio",
  dangerous: "Perigosa",
  sexual: "Conteúdo sexual",
  misinformation: "Informação errada",
  other: "Outro motivo",
} as const;

export type AssistantReportReason = keyof typeof ASSISTANT_REPORT_REASONS;

export const REPORT_DETAILS_MAX = 500;
