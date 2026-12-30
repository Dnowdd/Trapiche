import { describe, expect, it, vi } from "vitest";
import { hasBlank, type DraftRequest } from "@/lib/support-draft";

vi.mock("@/lib/db", () => ({ db: {} }));

const { buildReplyPrompt, greetingFor, hideEmails, parseDraftRequest } =
  await import("@/lib/assistant/support-reply");

const ticket = {
  subject: "Capa errada, fale com ana@exemplo.com",
  category: "BOOK_DATA" as const,
  messages: [
    {
      staff: false,
      body: "Sou ana.b+x@exemplo.com.br, pode trocar?",
      images: 2,
    },
  ],
};
const request: DraftRequest = {
  ticketId: "t1",
  outcome: "declined",
  context: "A capa é da edição certa. Avisar ana@exemplo.com",
  tone: "direct",
  edit: null,
  draft: "",
};

describe("support reply drafts", () => {
  it("never sends an email address", () => {
    const prompt = buildReplyPrompt(
      ticket,
      { ...request, edit: "polish", draft: "Escreva para ana@exemplo.com" },
      true,
    );
    expect(prompt).not.toContain("@exemplo");
    expect(prompt.match(/\[e-mail\]/g)).toHaveLength(4);
    expect(hideEmails("sem endereço, só @ana")).toBe("sem endereço, só @ana");
  });

  it("tells the decision, the context and the images it can't see", () => {
    const prompt = buildReplyPrompt(ticket, request, false);
    expect(prompt).toContain("Decisão: Não acatado.");
    expect(prompt).toContain("A capa é da edição certa.");
    expect(prompt).toContain('"imagens_que_voce_nao_ve":2');
    expect(
      buildReplyPrompt(ticket, { ...request, outcome: null }, false),
    ).toContain("Decisão: nenhuma informada.");
  });

  it("greets by first name only in the first reply", () => {
    expect(greetingFor("Ana Beatriz", request, false)).toBe("Oi, Ana!\n\n");
    expect(
      greetingFor("Ana Beatriz", { ...request, tone: "formal" }, false),
    ).toBe("Olá, Ana!\n\n");
    expect(greetingFor("Ana Beatriz", request, true)).toBe("");
  });

  it("keeps the greeting of a draft out of the prompt and in the result", () => {
    const edit = {
      ...request,
      edit: "shorter" as const,
      draft: "Oi, Ana!\n\nNão vamos trocar a capa.",
    };
    expect(greetingFor("Ana Beatriz", edit, true)).toBe("Oi, Ana!\n\n");
    const prompt = buildReplyPrompt(ticket, edit, true);
    expect(prompt).not.toContain("Oi, Ana!");
    expect(prompt).toContain("Não vamos trocar a capa.");
    expect(prompt).not.toContain("- Decisão:");
  });

  it("validates the request", () => {
    expect(parseDraftRequest(null)).toBe("Ticket não encontrado.");
    expect(parseDraftRequest({ ticketId: "t1", edit: "shorter" })).toBe(
      "Escreva um rascunho antes de ajustar.",
    );
    expect(
      parseDraftRequest({ ticketId: "t1", context: "a".repeat(1501) }),
    ).toContain("1.500");
    expect(
      parseDraftRequest({ ticketId: "t1", outcome: "toString", tone: "x" }),
    ).toMatchObject({ outcome: null, tone: "warm", edit: null });
  });

  it("spots what is left to fill in", () => {
    expect(hasBlank("Volta em [completar: prazo].")).toBe(true);
    expect(hasBlank("Volta amanhã.")).toBe(false);
  });
});
