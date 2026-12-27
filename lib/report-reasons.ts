export const REPORT_REASONS = {
  spoiler: "Spoiler sem aviso",
  offensive: "Ofensivo ou discurso de ódio",
  impersonation: "Finge ser outra pessoa",
  spam: "Spam ou propaganda",
  other: "Outro motivo",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;
