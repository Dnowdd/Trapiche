"use client";

import { useState } from "react";
import Avatar from "@/components/shared/avatar";
import { Button, FormError } from "@/components/shared/form";
import Switch from "@/components/shared/switch";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { updatePrivacy, type PrivacyInput } from "@/lib/actions/profile";
import type { ProfileData } from "@/lib/queries/profile";
import { cn } from "@/lib/utils";
import UnblockButton from "./unblock-button";
import { SettingsFooter, settingsForm, settingsTitle } from "./settings-layout";

const OPTIONS = [
  {
    id: "PUBLIC",
    title: "Público",
    body: "Qualquer pessoa vê seu perfil, mesmo sem conta.",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </>
    ),
  },
  {
    id: "MEMBERS",
    title: "Só quem tem conta",
    body: "Visitantes sem login veem só seu nome.",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" />
      </>
    ),
  },
  {
    id: "PRIVATE",
    title: "Só eu",
    body: "Ninguém além de você vê sua estante, seu diário ou suas atividades.",
    icon: (
      <>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
        <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
      </>
    ),
  },
] as const;

const PHOTO_OPTIONS = [
  { id: "PUBLIC", label: "Todos" },
  { id: "MEMBERS", label: "Só quem tem conta" },
  { id: "PRIVATE", label: "Só eu" },
] as const;

const PHOTO_HINT = {
  PUBLIC:
    "Sua foto aparece no perfil, nas resenhas, nas citações e nas listas.",
  MEMBERS: "Visitantes sem login veem suas iniciais no lugar da foto.",
  PRIVATE: "Os outros leitores veem suas iniciais no lugar da foto.",
};

const SECTIONS = [
  {
    key: "showShelf",
    label: "Estante",
    description: "Seus livros por status, o que você está lendo e a pilha.",
  },
  {
    key: "showDiary",
    label: "Diário e retrospectiva",
    description: "Sessões de leitura, heatmap, estatísticas do ano.",
  },
  {
    key: "showActivity",
    label: "Atividade recente",
    description: "O histórico do que você começou, terminou e avaliou.",
  },
  {
    key: "showGoal",
    label: "Meta e desafios",
    description: "Sua meta anual, seus desafios e seus troféus.",
  },
  {
    key: "showLikes",
    label: "Curtidas",
    description: "Os livros que você curtiu.",
  },
  {
    key: "showCity",
    label: "Cidade",
    description: "A cidade que aparece abaixo do seu nome.",
  },
] as const;

export default function PrivacySettings({
  initial,
  handle,
  blocked,
  onDone,
}: {
  initial: PrivacyInput;
  handle: string;
  blocked: ProfileData["blocked"];
  onDone: () => void;
}) {
  const [value, setValue] = useState<PrivacyInput>(initial);
  const { pending, error, run } = useAction();
  const set = <K extends keyof PrivacyInput>(k: K, v: PrivacyInput[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));
  const photo = value.photoVisibility ?? "PUBLIC";
  const closed = value.profileVisibility === "PRIVATE";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => updatePrivacy(value),
      () => {
        onDone();
        toast("Privacidade atualizada.");
      },
    );
  };

  return (
    <form onSubmit={submit} className={settingsForm}>
      <FormError message={error} />
      <h3 className={cn(settingsTitle, "mb-3")}>Quem pode ver seu perfil</h3>
      <div
        role="radiogroup"
        aria-label="Quem pode ver seu perfil"
        className="grid gap-2"
      >
        {OPTIONS.map((o) => {
          const active = value.profileVisibility === o.id;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={active}
              key={o.id}
              onClick={() => set("profileVisibility", o.id)}
              className={cn(
                "flex items-start gap-3.5 text-left rounded-[22px] border-[1.5px] px-4 py-3.5 cursor-pointer transition-colors duration-150",
                active
                  ? "border-(--ink-2) bg-(--yellow-soft)"
                  : "border-[rgba(var(--ink-rgb),0.12)] hover:bg-[rgba(var(--ink-rgb),0.03)]",
              )}
            >
              <span
                className={cn(
                  "size-9 shrink-0 rounded-full flex items-center justify-center",
                  active
                    ? "bg-(--ink-2) text-(--yellow)"
                    : "bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-3)",
                )}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {o.icon}
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold text-(--ink)">
                  {o.title}
                </span>
                <span className="block mt-0.5 text-[13px] text-(--ink-4) leading-normal">
                  {o.body}
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "mt-1 size-4.5 shrink-0 rounded-full border-2 flex items-center justify-center",
                  active
                    ? "border-(--ink-2)"
                    : "border-[rgba(var(--ink-rgb),0.25)]",
                )}
              >
                {active && (
                  <span className="size-2 rounded-full bg-(--ink-2)" />
                )}
              </span>
            </button>
          );
        })}
      </div>

      <h3 id="photo-privacy" className={cn(settingsTitle, "mt-8")}>
        Quem pode ver sua foto
      </h3>
      <div
        role="radiogroup"
        aria-labelledby="photo-privacy"
        className="mt-3 flex flex-wrap gap-2"
      >
        {PHOTO_OPTIONS.map((o) => (
          <label
            key={o.id}
            className="relative h-10 inline-flex items-center rounded-full border-[1.5px] border-[rgba(var(--ink-rgb),0.12)] px-4 text-[14px] font-semibold text-(--ink-3) cursor-pointer transition-colors duration-150 hover:bg-[rgba(var(--ink-rgb),0.03)] has-checked:border-(--ink-2) has-checked:bg-(--yellow-soft) has-checked:text-(--ink) has-focus-visible:shadow-[0_0_0_4px_rgba(255,231,103,0.55)]"
          >
            <input
              type="radio"
              name="photoVisibility"
              className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
              checked={photo === o.id}
              onChange={() => set("photoVisibility", o.id)}
            />
            {o.label}
          </label>
        ))}
      </div>
      <p className="m-0 mt-2 text-[13px] text-(--ink-4)" aria-live="polite">
        {PHOTO_HINT[photo]}
      </p>

      <h3 className={cn(settingsTitle, "mt-8")}>
        O que aparece para os outros
      </h3>
      <p className="m-0 mt-1 text-[13px] text-(--ink-4)">
        {closed
          ? "Com o perfil fechado, nada disso aparece para ninguém."
          : "Escolha o que fica visível para quem pode ver seu perfil."}
      </p>
      <div className="mt-1 divide-y divide-(--rule)">
        {SECTIONS.map((s) => (
          <Switch
            key={s.key}
            label={s.label}
            description={s.description}
            checked={value[s.key]}
            disabled={closed}
            onChange={(v) => set(s.key, v)}
          />
        ))}
      </div>

      <h3 className={cn(settingsTitle, "mt-8")}>Buscadores</h3>
      <div className="divide-y divide-(--rule)">
        <Switch
          label="Aparecer no Google e em outros buscadores"
          description="Só vale para perfis públicos. Desligado, pedimos aos buscadores que não indexem seu perfil."
          checked={value.searchIndexing && value.profileVisibility === "PUBLIC"}
          disabled={value.profileVisibility !== "PUBLIC"}
          onChange={(v) => set("searchIndexing", v)}
        />
      </div>

      <h3 className={cn(settingsTitle, "mt-8")}>Pessoas bloqueadas</h3>
      {blocked.length === 0 ? (
        <p className="m-0 mt-1 text-[13px] leading-normal text-(--ink-4)">
          Você não bloqueou ninguém. Para bloquear, use o botão no perfil ou o
          menu de uma resenha ou comentário.
        </p>
      ) : (
        <ul className="m-0 mt-1 p-0 list-none divide-y divide-(--rule)">
          {blocked.map((b) => (
            <li key={b.id} className="flex items-center gap-3 py-3">
              <Avatar name={b.name} image={b.image} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold text-(--ink-2)">
                  {b.name}
                </div>
                <div className="truncate text-[12px] text-(--ink-4)">
                  @{b.handle}
                </div>
                <div className="text-[12px] text-(--ink-4)">{b.since}</div>
              </div>
              <UnblockButton
                id={b.id}
                handle={b.handle}
                className="h-9 px-3.5 text-[13px]"
              />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 rounded-[14px] bg-[rgba(var(--ink-rgb),0.05)] px-4 py-3 text-[13px] leading-normal text-(--ink-3)">
        Mesmo com o perfil fechado, suas resenhas, seus comentários e suas
        citações públicas continuam nas páginas dos livros, e suas listas
        públicas continuam abertas. Para esconder uma citação ou uma lista, mude
        a visibilidade dela.
      </div>

      <SettingsFooter>
        <a
          href={`/u/${handle}?visitante=1`}
          className="mr-auto self-center text-[13px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
        >
          Ver como visitante
        </a>
        <Button type="submit" loading={pending}>
          Salvar privacidade
        </Button>
      </SettingsFooter>
    </form>
  );
}
