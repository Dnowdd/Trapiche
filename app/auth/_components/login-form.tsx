import Link from "next/link";
import { MailIcon, LockIcon } from "./icons";
import Field from "./field";
import CheckField from "./check-field";
import SubmitButton from "./submit-button";
import type { AuthErrors, AuthMode } from "./types";

interface LoginFormProps {
  email: string;
  setEmail: (v: string) => void;
  pw: string;
  setPw: (v: string) => void;
  showPw: boolean;
  setShowPw: (v: boolean) => void;
  remember: boolean;
  setRemember: (v: boolean) => void;
  loading: boolean;
  go: (mode: AuthMode) => void;
  submit: (e: React.FormEvent<HTMLFormElement>) => void;
  errors: AuthErrors;
  social?: React.ReactNode;
}

export default function LoginForm({
  email,
  setEmail,
  pw,
  setPw,
  showPw,
  setShowPw,
  remember,
  setRemember,
  loading,
  go,
  submit,
  errors,
  social,
}: LoginFormProps) {
  return (
    <form
      className="animate-[modeIn_0.4s_cubic-bezier(0.2,0.7,0.2,1)]"
      onSubmit={submit}
      noValidate
    >
      <div className="mb-7">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.08em] uppercase flex items-center gap-2 mb-3.5">
          <span className="w-1.25 h-1.25 rounded-full bg-(--ink-3)"></span>
          Bem-vindo de volta
        </div>
        <h1
          tabIndex={-1}
          className="m-0 mb-2 outline-none text-[34px] font-extrabold tracking-tight leading-[1.05] text-(--ink) text-balance"
        >
          Atraque no porto.
        </h1>
        <p className="m-0 text-[14px] text-(--ink-3) leading-[1.55]">
          Suas estantes, seu diário e suas listas estão esperando.
        </p>
      </div>

      {social}
      <Field
        name="email"
        label="E-mail"
        error={errors.email}
        icon={<MailIcon />}
        type="email"
        placeholder="voce@email.com"
        value={email}
        onChange={setEmail}
        autoComplete="username"
      />
      <Field
        name="password"
        label="Senha"
        error={errors.password}
        icon={<LockIcon />}
        placeholder="Sua senha"
        value={pw}
        onChange={setPw}
        toggle
        shown={showPw}
        onToggle={() => setShowPw(!showPw)}
        autoComplete="current-password"
        foot={
          <div className="flex justify-end mt-1.75">
            <button
              type="button"
              className="text-[12px] text-(--ink-3) cursor-pointer border-b border-transparent hover:text-(--ink-2) hover:border-(--ink-4)"
              onClick={() => go("forgot")}
            >
              Esqueci minha senha
            </button>
          </div>
        }
      />

      <CheckField
        name="remember"
        className="mt-1 mb-5"
        checked={remember}
        onChange={setRemember}
      >
        Manter conectado neste dispositivo
      </CheckField>

      <SubmitButton loading={loading}>Entrar</SubmitButton>

      <div className="mt-5.5 text-center text-[12px] text-(--ink-4) leading-normal">
        Ao entrar você concorda com os{" "}
        <Link
          prefetch={false}
          href="/termos"
          target="_blank"
          className="text-(--ink-3) border-b border-(--ink-4) hover:text-(--ink-2)"
        >
          Termos
        </Link>{" "}
        e a{" "}
        <Link
          prefetch={false}
          href="/privacidade"
          target="_blank"
          className="text-(--ink-3) border-b border-(--ink-4) hover:text-(--ink-2)"
        >
          Política de Privacidade
        </Link>
        .
      </div>
    </form>
  );
}
