import Link from "next/link";
import { MailIcon, LockIcon, UserIcon, AtIcon } from "./icons";
import Field from "./field";
import CheckField from "./check-field";
import PasswordStrength from "./password-strength";
import SubmitButton from "./submit-button";
import type { AuthErrors } from "./types";

interface RegisterFormProps {
  name: string;
  setName: (v: string) => void;
  handle: string;
  setHandle: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  pw: string;
  setPw: (v: string) => void;
  showPw: boolean;
  setShowPw: (v: boolean) => void;
  score: number;
  agree: boolean;
  setAgree: (v: boolean) => void;
  loading: boolean;
  submit: (e: React.FormEvent<HTMLFormElement>) => void;
  errors: AuthErrors;
  social?: React.ReactNode;
}

export default function RegisterForm({
  name,
  setName,
  handle,
  setHandle,
  email,
  setEmail,
  pw,
  setPw,
  showPw,
  setShowPw,
  score,
  agree,
  setAgree,
  loading,
  submit,
  errors,
  social,
}: RegisterFormProps) {
  return (
    <form
      className="animate-[modeIn_0.4s_cubic-bezier(0.2,0.7,0.2,1)]"
      onSubmit={submit}
      noValidate
    >
      <div className="mb-3.5">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.08em] uppercase flex items-center gap-2 mb-3.5">
          <span className="w-1.25 h-1.25 rounded-full bg-(--ink-3)"></span>É de
          graça, sempre
        </div>
        <h1
          tabIndex={-1}
          className="m-0 mb-2 outline-none text-[34px] font-extrabold tracking-tight leading-[1.05] text-(--ink) text-balance"
        >
          Crie sua conta.
        </h1>
        <p className="m-0 text-[14px] text-(--ink-3) leading-[1.55]">
          Comece a catalogar suas leituras em menos de um minuto.
        </p>
      </div>

      <CheckField
        name="agree"
        className="mt-1 mb-4"
        checked={agree}
        onChange={setAgree}
        error={errors.agree}
      >
        Li e aceito os{" "}
        <Link
          prefetch={false}
          href="/termos"
          target="_blank"
          className="text-(--ink-2) font-semibold border-b border-(--ink-4) hover:border-(--ink-2)"
        >
          Termos de uso
        </Link>{" "}
        e a{" "}
        <Link
          prefetch={false}
          href="/privacidade"
          target="_blank"
          className="text-(--ink-2) font-semibold border-b border-(--ink-4) hover:border-(--ink-2)"
        >
          Política de Privacidade
        </Link>{" "}
        do Trapiche.
      </CheckField>

      {social}
      <div className="grid grid-cols-2 gap-3.5">
        <Field
          name="name"
          label="Nome"
          error={errors.name}
          icon={<UserIcon />}
          placeholder="Como te chamam"
          value={name}
          onChange={setName}
          autoComplete="name"
        />
        <Field
          name="handle"
          label="Usuário"
          error={errors.handle}
          icon={<AtIcon />}
          placeholder="seu_user"
          value={handle}
          onChange={setHandle}
          autoComplete="nickname"
        />
      </div>
      <Field
        name="email"
        label="E-mail"
        error={errors.email}
        icon={<MailIcon />}
        type="email"
        placeholder="voce@email.com"
        value={email}
        onChange={setEmail}
        autoComplete="email"
      />
      <Field
        name="password"
        label="Senha"
        error={errors.password}
        icon={<LockIcon />}
        placeholder="Crie uma senha forte"
        value={pw}
        onChange={setPw}
        toggle
        shown={showPw}
        onToggle={() => setShowPw(!showPw)}
        autoComplete="new-password"
        foot={<PasswordStrength pw={pw} score={score} showReqs />}
      />

      <SubmitButton loading={loading}>Criar minha conta</SubmitButton>
    </form>
  );
}
