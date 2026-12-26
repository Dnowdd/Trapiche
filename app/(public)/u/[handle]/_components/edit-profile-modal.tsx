"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextArea,
  TextInput,
} from "@/components/shared/form";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { deleteAccount, updateProfile } from "@/lib/actions/profile";
import { refreshSession, signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import AccountSettings from "./account-settings";
import ConfirmModal from "./confirm-modal";
import PrivacySettings from "./privacy-settings";
import EmailSettings from "./email-settings";
import type { ProfileData } from "@/lib/queries/profile";

type ModalTab = "perfil" | "privacidade" | "emails" | "conta";

const MODAL_TABS = [
  ["perfil", "Perfil"],
  ["privacidade", "Privacidade"],
  ["emails", "E-mails"],
  ["conta", "Conta"],
] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: {
    name: string;
    handle: string;
    bio: string | null;
    city: string | null;
  };
  privacy: NonNullable<ProfileData["privacy"]>;
  account: NonNullable<ProfileData["account"]>;
  initialTab?: ModalTab;
}

export default function EditProfileModal({
  open,
  onOpenChange,
  user,
  privacy,
  account,
  initialTab = "perfil",
}: Props) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [handle, setHandle] = useState(user.handle);
  const [city, setCity] = useState(user.city ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const { inactivityReminder, monthlyDigest, ...privacyInput } = privacy;
  const { pending, error, run } = useAction();
  const removing = useAction();
  const [confirming, setConfirming] = useState(false);
  const [removed, setRemoved] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => updateProfile({ name, handle, city, bio }),
      (data) => {
        onOpenChange(false);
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
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Seu perfil"
      title="Editar perfil"
      width={540}
    >
      <div
        role="tablist"
        aria-label="Configurações do perfil"
        onKeyDown={(e) => {
          const step =
            e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const at = MODAL_TABS.findIndex(([id]) => id === tab);
          const next = (at + step + MODAL_TABS.length) % MODAL_TABS.length;
          setTab(MODAL_TABS[next][0]);
          e.currentTarget
            .querySelectorAll<HTMLElement>('[role="tab"]')
            [next].focus();
        }}
        className="flex gap-1 p-1 mb-5 rounded-[12px] bg-[rgba(var(--ink-rgb),0.06)] overflow-x-auto [scrollbar-width:none]"
      >
        {MODAL_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            className={cn(
              "flex-1 h-9 px-3 whitespace-nowrap rounded-[9px] text-[13px] font-semibold cursor-pointer transition-colors duration-120",
              tab === id
                ? "bg-(--cream) text-(--ink) shadow-[0_1px_2px_rgba(var(--shadow-rgb),0.12)]"
                : "text-(--ink-4) hover:text-(--ink-2)",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "privacidade" ? (
        <PrivacySettings
          initial={privacyInput}
          handle={user.handle}
          onDone={() => onOpenChange(false)}
        />
      ) : tab === "emails" ? (
        <EmailSettings
          initial={{ inactivityReminder, monthlyDigest }}
          onDone={() => onOpenChange(false)}
        />
      ) : tab === "conta" ? (
        <AccountSettings account={account} />
      ) : (
        <form onSubmit={submit}>
          <FormError message={error} />
          <div className="grid sm:grid-cols-2 gap-x-3.5">
            <FormField label="Nome">
              <TextInput
                value={name}
                maxLength={60}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField label="Usuário" hint="Muda o endereço do seu perfil.">
              <TextInput
                value={handle}
                maxLength={30}
                required
                onChange={(e) => setHandle(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Cidade" hint="Opcional">
            <TextInput
              value={city}
              maxLength={60}
              placeholder="Ex.: Recife · PE"
              onChange={(e) => setCity(e.target.value)}
            />
          </FormField>
          <FormField label="Bio" hint={`Opcional · ${bio.length}/400`}>
            <TextArea
              value={bio}
              maxLength={400}
              placeholder="O que você gosta de ler?"
              onChange={(e) => setBio(e.target.value)}
            />
          </FormField>
          <FormActions>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={pending}>
              Salvar
            </Button>
          </FormActions>
        </form>
      )}

      {tab === "conta" && (
        <section className="mt-7 pt-5 border-t border-(--rule)">
          <div className="font-mono text-[10px] text-(--ink-3) tracking-[0.06em] uppercase mb-2">
            Seus dados
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <a
              href="/api/me/export"
              className="h-9 px-3.5 rounded-[10px] border border-[rgba(var(--ink-rgb),0.2)] text-[12px] font-medium text-(--ink-2) inline-flex items-center justify-center hover:bg-(--yellow-soft)"
            >
              Baixar meus dados (JSON)
            </a>
            <a
              href="/api/me/export.csv"
              className="h-9 px-3.5 rounded-[10px] border border-[rgba(var(--ink-rgb),0.2)] text-[12px] font-medium text-(--ink-2) inline-flex items-center justify-center hover:bg-(--yellow-soft)"
            >
              Estante em CSV (Goodreads)
            </a>
            <button
              type="button"
              className="h-9 px-3.5 rounded-[10px] border border-[rgba(154,74,42,0.35)] text-[12px] font-medium text-(--danger) cursor-pointer hover:bg-[rgba(154,74,42,0.06)]"
              onClick={() => {
                removing.setError("");
                setConfirming(true);
              }}
            >
              Excluir minha conta
            </button>
          </div>
        </section>
      )}
      {confirming && (
        <ConfirmModal
          title="Excluir sua conta?"
          confirmLabel="Excluir para sempre"
          expected={`@${user.handle}`}
          pending={removing.pending || removed}
          error={removing.error}
          onClose={() => setConfirming(false)}
          onConfirm={(typed) =>
            removing.run(
              () => deleteAccount(typed),
              async () => {
                setRemoved(true);
                await signOut().catch(() => {});
                window.location.replace("/");
              },
            )
          }
        >
          <p className="m-0">
            Isso apaga sua conta, sua estante, suas leituras, resenhas, citações
            e listas.
          </p>
          <p className="m-0 mt-2.5">
            As listas que você criou e compartilhou também somem para todas as
            pessoas que participam delas.
          </p>
          <p className="m-0 mt-2.5 font-semibold text-(--ink-2)">
            Não dá para desfazer.
          </p>
        </ConfirmModal>
      )}
    </Modal>
  );
}
