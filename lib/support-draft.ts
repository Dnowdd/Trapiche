export const DRAFT_OUTCOMES = {
  accepted: "Acatado",
  partial: "Acatado em parte",
  declined: "Não acatado",
  fixed: "Já resolvido",
  reviewing: "Em análise",
  need_info: "Falta informação",
} as const;

export type DraftOutcome = keyof typeof DRAFT_OUTCOMES;

export const DRAFT_TONES = {
  warm: "Acolhedor",
  direct: "Direto",
  formal: "Formal",
} as const;

export type DraftTone = keyof typeof DRAFT_TONES;

export const DRAFT_EDITS = {
  polish: "Revisar",
  shorter: "Encurtar",
  warmer: "Mais gentil",
  longer: "Explicar melhor",
} as const;

export type DraftEdit = keyof typeof DRAFT_EDITS;

export const DRAFT_CONTEXT_MAX = 1500;

export interface DraftRequest {
  ticketId: string;
  outcome: DraftOutcome | null;
  context: string;
  tone: DraftTone;
  edit: DraftEdit | null;
  draft: string;
}

export type DraftEvent =
  | { type: "delta"; text: string }
  | { type: "done"; truncated: boolean }
  | { type: "error"; message: string };

export const hasBlank = (text: string) => /\[completar/i.test(text);
