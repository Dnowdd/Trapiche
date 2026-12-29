"use client";

import { useState } from "react";
import { Eye, KeyRound, Mail, UserRound } from "lucide-react";
import Modal from "@/components/shared/modal";
import { useAction } from "@/components/reading/use-action";
import { deleteAccount } from "@/lib/actions/profile";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import AccountSettings from "./account-settings";
import ConfirmModal from "./confirm-modal";
import PrivacySettings from "./privacy-settings";
import EmailSettings from "./email-settings";
import ProfileForm, { type EditableUser } from "./profile-form";
import type { WonTrophy } from "./profile-trophies";
import { settingsTitle } from "./settings-layout";
import type { ProfileData } from "@/lib/queries/profile";

type ModalTab = "perfil" | "privacidade" | "emails" | "conta";

const MODAL_TABS = [
  ["perfil", "Perfil", UserRound],
  ["privacidade", "Privacidade", Eye],
  ["emails", "E-mails", Mail],
  ["conta", "Conta", KeyRound],
] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: EditableUser;
  trophies: WonTrophy[];
  privacy: NonNullable<ProfileData["privacy"]>;
  account: NonNullable<ProfileData["account"]>;
  blocked: ProfileData["blocked"];
  initialTab?: ModalTab;
  deleting?: boolean;
}

export default function EditProfileModal({
  open,
  onOpenChange,
  user,
  trophies,
  privacy,
  account,
  blocked,
  initialTab = "perfil",
  deleting = false,
}: Props) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const { inactivityReminder, monthlyDigest, ...privacyInput } = privacy;
  const removing = useAction();
  const [confirming, setConfirming] = useState(deleting);
  const [removed, setRemoved] = useState(false);

  const nav = (
    <div
      role="tablist"
      aria-label="Configurações do perfil"
      onKeyDown={(e) => {
        const step = ["ArrowRight", "ArrowDown"].includes(e.key)
          ? 1
          : ["ArrowLeft", "ArrowUp"].includes(e.key)
            ? -1
            : 0;
        if (!step) return;
        e.preventDefault();
        const at = MODAL_TABS.findIndex(([id]) => id === tab);
        const next = (at + step + MODAL_TABS.length) % MODAL_TABS.length;
        setTab(MODAL_TABS[next][0]);
        e.currentTarget
          .querySelectorAll<HTMLElement>('[role="tab"]')
          [next].focus();
      }}
      className="grid grid-cols-4 gap-1 sm:flex sm:flex-col"
    >
      {MODAL_TABS.map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          tabIndex={tab === id ? 0 : -1}
          onClick={() => setTab(id)}
          className={cn(
            "flex items-center gap-2.5 rounded-[14px] font-semibold cursor-pointer transition-colors duration-120 max-sm:flex-col max-sm:gap-1 max-sm:py-2 max-sm:text-[12px] sm:h-10.5 sm:px-3 sm:text-[14px]",
            tab === id
              ? "bg-(--yellow) text-(--ink)"
              : "text-(--ink-3) hover:bg-[rgba(var(--ink-rgb),0.06)] hover:text-(--ink)",
          )}
        >
          <Icon size={17} aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Editar perfil"
      width={780}
      aside={nav}
    >
      {tab === "privacidade" ? (
        <PrivacySettings
          initial={privacyInput}
          handle={user.handle}
          blocked={blocked}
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
        <ProfileForm
          user={user}
          trophies={trophies}
          onDone={() => onOpenChange(false)}
        />
      )}

      {tab === "conta" && (
        <section className="mt-7 pt-5 border-t border-(--rule)">
          <h3 className={cn(settingsTitle, "mb-3")}>Seus dados</h3>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
            <a
              href="/api/me/export"
              className="h-9 px-3.5 rounded-full border border-[rgba(var(--ink-rgb),0.2)] text-[13px] font-medium text-(--ink-2) inline-flex items-center justify-center hover:bg-(--yellow-soft)"
            >
              Baixar meus dados (JSON)
            </a>
            <a
              href="/api/me/export.csv"
              className="h-9 px-3.5 rounded-full border border-[rgba(var(--ink-rgb),0.2)] text-[13px] font-medium text-(--ink-2) inline-flex items-center justify-center hover:bg-(--yellow-soft)"
            >
              Estante em CSV (Goodreads)
            </a>
            <button
              type="button"
              className="h-9 px-3.5 rounded-full border border-[rgba(154,74,42,0.35)] text-[13px] font-medium text-(--danger) cursor-pointer hover:bg-[rgba(154,74,42,0.06)]"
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
