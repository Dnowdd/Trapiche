"use client";

import { useEffect, useState } from "react";
import {
  Button,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { authClient } from "@/lib/auth-client";
import type { ProfileData } from "@/lib/queries/profile";
import { authErrorMessage } from "@/app/auth/_components/errors";
import { cn } from "@/lib/utils";
import { settingsTitle } from "./settings-layout";
import PasswordStrength, {
  scorePassword,
} from "@/app/auth/_components/password-strength";

const OFFLINE =
  "Não deu para falar com o Trapiche. Confira sua conexão e tente de novo.";

type AuthError = { code?: string; message?: string; status: number };

async function attempt(
  request: () => Promise<{ error: AuthError | null }>,
  describe: (error: AuthError) => string,
) {
  try {
    const { error } = await request();
    return error ? describe(error) : "";
  } catch {
    return OFFLINE;
  }
}

const sectionTitle = cn(settingsTitle, "mb-3");

type Account = NonNullable<ProfileData["account"]>;

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (next.length < 8)
      return setError("A senha nova precisa ter pelo menos 8 caracteres.");
    if (next !== confirm) return setError("As senhas novas não são iguais.");
    if (next === current)
      return setError("A senha nova precisa ser diferente da atual.");
    setPending(true);
    const problem = await attempt(
      () =>
        authClient.changePassword({
          currentPassword: current,
          newPassword: next,
          revokeOtherSessions: true,
        }),
      (err) =>
        err.code === "INVALID_PASSWORD"
          ? "A senha atual está incorreta."
          : authErrorMessage(err, "Não deu pra trocar a senha agora."),
    );
    setPending(false);
    if (problem) return setError(problem);
    setCurrent("");
    setNext("");
    setConfirm("");
    toast("Senha alterada. Outros aparelhos foram desconectados.");
  };

  return (
    <form onSubmit={submit}>
      <h3 className={sectionTitle}>Trocar senha</h3>
      <FormError message={error} />
      <FormField label="Senha atual">
        <TextInput
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha atual"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </FormField>
      <div className="grid sm:grid-cols-2 gap-x-3.5">
        <FormField label="Senha nova" className="mb-2">
          <TextInput
            type="password"
            autoComplete="new-password"
            placeholder="Crie uma senha forte"
            required
            minLength={8}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </FormField>
        <FormField label="Repita a senha nova" className="mb-2">
          <TextInput
            type="password"
            autoComplete="new-password"
            placeholder="Repita a senha"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </FormField>
      </div>
      <PasswordStrength pw={next} score={scorePassword(next)} />
      <div className="mt-4 flex justify-end">
        <Button type="submit" loading={pending}>
          Trocar senha
        </Button>
      </div>
    </form>
  );
}

function CreatePassword({ email }: { email: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async () => {
    setError("");
    setPending(true);
    const problem = await attempt(
      () =>
        authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/auth`,
        }),
      (err) => authErrorMessage(err, "Não deu pra enviar o e-mail agora."),
    );
    setPending(false);
    if (problem) setError(problem);
    else setSent(true);
  };

  return (
    <div>
      <h3 className={sectionTitle}>Senha</h3>
      <FormError message={error} />
      <p className="m-0 text-[14px] text-(--ink-3) leading-normal">
        {sent ? (
          <>
            Mandamos um link para <strong>{email}</strong>. Ele expira em 30
            minutos.
          </>
        ) : (
          "Você entra com o Google. Crie uma senha para entrar também com e-mail, inclusive no app."
        )}
      </p>
      {!sent && (
        <Button
          type="button"
          variant="ghost"
          className="mt-3"
          loading={pending}
          onClick={send}
        >
          Criar senha
        </Button>
      )}
    </div>
  );
}

function EmailForm({ account }: { account: Account }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<{ to: string; viaOld: boolean } | null>(
    null,
  );
  const current = account.email;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const newEmail = email.trim().toLowerCase();
    if (newEmail === current) return setError("Esse já é o seu e-mail.");
    setPending(true);
    const problem = await attempt(
      () => authClient.changeEmail({ newEmail, callbackURL: "/profile" }),
      (err) => authErrorMessage(err, "Não deu pra trocar o e-mail agora."),
    );
    setPending(false);
    if (problem) return setError(problem);
    setSent(
      account.emailVerified
        ? { to: current, viaOld: true }
        : { to: newEmail, viaOld: false },
    );
    setEmail("");
  };

  return (
    <form onSubmit={submit}>
      <h3 className={sectionTitle}>Trocar e-mail</h3>
      <p className="m-0 mb-3 text-[14px] text-(--ink-3)">
        E-mail atual:{" "}
        <strong className="text-(--ink-2) font-semibold">{current}</strong>
      </p>
      {sent ? (
        <div className="rounded-[14px] bg-(--yellow-soft) border border-(--yellow-deep) px-3.5 py-3 text-[14px] text-(--ink-2) leading-normal">
          Mandamos um link para <strong>{sent.to}</strong>.{" "}
          {sent.viaOld
            ? "Aprove a troca por lá e depois confirme o novo endereço."
            : "Confirme por lá pra concluir a troca."}{" "}
          Até lá, nada muda.
        </div>
      ) : (
        <>
          <FormError message={error} />
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-start">
            <TextInput
              type="email"
              autoComplete="email"
              required
              aria-label="Novo e-mail"
              placeholder="novo@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" variant="ghost" loading={pending}>
              Trocar e-mail
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

function useProviders() {
  const [providers, setProviders] = useState<string[] | null>(null);
  useEffect(() => {
    authClient
      .listAccounts()
      .then(({ data }) =>
        setProviders(data?.map((a) => a.providerId) ?? ["credential"]),
      )
      .catch(() => setProviders(["credential"]));
  }, []);
  return providers;
}

export default function AccountSettings({ account }: { account: Account }) {
  const providers = useProviders();
  const hasPassword = providers?.includes("credential") ?? true;
  const google = providers?.includes("google") ?? false;

  return (
    <div className="flex flex-col gap-7">
      <EmailForm account={account} />
      <div className="h-px bg-(--rule)" />
      {hasPassword ? (
        <PasswordForm />
      ) : (
        <CreatePassword email={account.email} />
      )}
      {google && hasPassword && (
        <p className="m-0 -mt-3 text-[13px] text-(--ink-4)">
          Sua conta também está ligada ao Google.
        </p>
      )}
    </div>
  );
}
