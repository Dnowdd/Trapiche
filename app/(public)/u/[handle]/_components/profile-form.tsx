"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Medal from "@/components/challenges/medal";
import { useAction } from "@/components/reading/use-action";
import {
  Button,
  FormError,
  TextArea,
  TextInput,
} from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { featureTrophy } from "@/lib/actions/challenges";
import { updateProfile } from "@/lib/actions/profile";
import { refreshSession } from "@/lib/auth-client";
import { TIER_LABEL } from "@/lib/challenges";
import AvatarEditor from "./avatar-editor";
import { ringOf, type WonTrophy } from "./profile-trophies";
import { SettingsFooter, settingsForm, settingsTitle } from "./settings-layout";

export interface EditableUser {
  name: string;
  handle: string;
  bio: string | null;
  city: string | null;
  image: string | null;
}

const BIO_MAX = 400;

function Field({
  label,
  aside,
  hint,
  children,
}: {
  label: string;
  aside?: ReactNode;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label
          htmlFor={id}
          className="text-[14px] font-semibold text-(--ink-2)"
        >
          {label}
        </label>
        {aside && (
          <span className="text-[13px] tabular-nums text-(--ink-4)">
            {aside}
          </span>
        )}
      </div>
      {children(id)}
      {hint && (
        <p className="m-0 mt-1.5 text-[13px] leading-normal text-(--ink-3)">
          {hint}
        </p>
      )}
    </div>
  );
}

function FeaturedPicker({
  trophies,
  value,
  onChange,
}: {
  trophies: WonTrophy[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const picked = trophies.find((t) => t.id === value);
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={settingsTitle}>Troféu em destaque</legend>
      {trophies.length === 0 ? (
        <p className="m-0 mt-1 text-[14px] leading-normal text-(--ink-3)">
          Termine um desafio e o troféu dele pode aparecer ao lado do seu nome.{" "}
          <Link
            prefetch={false}
            href="/desafios"
            className="text-(--ink-2) border-b border-(--ink-4) hover:text-(--ink)"
          >
            Escolher um desafio
          </Link>
        </p>
      ) : (
        <>
          <p className="m-0 mt-1 text-[14px] text-(--ink-3)" aria-live="polite">
            {picked
              ? `${picked.title}, ${TIER_LABEL[picked.tier]}`
              : "Escolha um para aparecer ao lado do seu nome."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {[null, ...trophies].map((t) => (
              <label
                key={t?.id ?? "none"}
                title={t?.title ?? "Nenhum"}
                className="relative block w-13 rounded-full cursor-pointer transition-transform duration-200 ease-out hover:-translate-y-0.5"
              >
                <input
                  type="radio"
                  name="featured"
                  className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
                  checked={value === (t?.id ?? null)}
                  onChange={() => onChange(t?.id ?? null)}
                  aria-label={
                    t ? `${t.title}, ${TIER_LABEL[t.tier]}` : "Nenhum"
                  }
                />
                <span className="block rounded-full p-0.75 outline-2 outline-transparent peer-checked:outline-(--ink-2) peer-focus-visible:shadow-[0_0_0_6px_rgba(255,231,103,0.7)]">
                  {t ? (
                    <Medal trophy={t.trophy} ring={ringOf(t)} />
                  ) : (
                    <span className="flex aspect-square items-center justify-center rounded-full border-[1.5px] border-dashed border-(--ink-5) text-(--ink-4)">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        aria-hidden
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="m5.6 5.6 12.8 12.8" />
                      </svg>
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}

export default function ProfileForm({
  user,
  trophies,
  onDone,
}: {
  user: EditableUser;
  trophies: WonTrophy[];
  onDone: () => void;
}) {
  const router = useRouter();
  const saved = trophies.find((t) => t.featured)?.id ?? null;
  const [name, setName] = useState(user.name);
  const [handle, setHandle] = useState(user.handle);
  const [city, setCity] = useState(user.city ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [featured, setFeatured] = useState(saved);
  const { pending, error, run } = useAction();
  const medal = trophies.find((t) => t.id === featured);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      async () => {
        if (featured !== saved) {
          const result = await featureTrophy(featured);
          if (!result.ok) return result;
        }
        return updateProfile({ name, handle, city, bio });
      },
      (data) => {
        onDone();
        toast("Perfil atualizado.");
        void refreshSession().then(() => {
          if (data && data.handle !== user.handle)
            router.replace(`/u/${data.handle}`);
          router.refresh();
        });
      },
    );
  };

  return (
    <form onSubmit={submit} className={settingsForm}>
      <FormError message={error} />
      <div className="flex items-center gap-4 sm:gap-5">
        <AvatarEditor
          name={name || user.name}
          image={user.image}
          size={88}
          className="max-sm:size-18!"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="min-w-0 font-display text-[24px] sm:text-[28px] font-extrabold leading-[1.1] tracking-[-0.025em] text-(--ink) line-clamp-2 wrap-anywhere">
              {name || "Seu nome"}
            </span>
            {medal && (
              <Medal
                key={medal.id}
                trophy={medal.trophy}
                ring={ringOf(medal)}
                className="w-9 shrink-0 animate-[award_0.45s_ease-out]"
              />
            )}
          </div>
          <div className="mt-1 text-[14px] text-(--ink-3) wrap-anywhere">
            <span className="font-semibold text-(--ink-2)">
              @{handle.replace(/^@/, "")}
            </span>
            {city && <span className="ml-3">{city}</span>}
          </div>
        </div>
      </div>

      <div className="mt-7 grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field label="Nome">
          {(id) => (
            <TextInput
              id={id}
              value={name}
              maxLength={60}
              placeholder="Como te chamam"
              required
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Usuário"
          hint={
            handle.replace(/^@/, "") !== user.handle &&
            "O endereço do seu perfil também muda."
          }
        >
          {(id) => (
            <TextInput
              id={id}
              value={handle}
              maxLength={30}
              placeholder="seu_user"
              required
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setHandle(e.target.value)}
            />
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label="Cidade">
            {(id) => (
              <TextInput
                id={id}
                value={city}
                maxLength={60}
                placeholder="Recife, PE"
                onChange={(e) => setCity(e.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Bio" aside={`${bio.length}/${BIO_MAX}`}>
            {(id) => (
              <TextArea
                id={id}
                value={bio}
                maxLength={BIO_MAX}
                placeholder="O que você gosta de ler?"
                onChange={(e) => setBio(e.target.value)}
              />
            )}
          </Field>
        </div>
      </div>

      <div className="mt-6">
        <FeaturedPicker
          trophies={trophies}
          value={featured}
          onChange={setFeatured}
        />
      </div>

      <SettingsFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          Salvar
        </Button>
      </SettingsFooter>
    </form>
  );
}
