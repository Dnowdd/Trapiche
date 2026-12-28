import { MailIcon, ArrowBack } from "./icons";
import Field from "./field";
import SubmitButton from "./submit-button";
import type { AuthErrors, AuthMode } from "./types";

interface ForgotFormProps {
  email: string;
  setEmail: (v: string) => void;
  loading: boolean;
  go: (mode: AuthMode) => void;
  submit: (e: React.FormEvent<HTMLFormElement>) => void;
  errors: AuthErrors;
}

export default function ForgotForm({
  email,
  setEmail,
  loading,
  go,
  submit,
  errors,
}: ForgotFormProps) {
  return (
    <form
      className="animate-[modeIn_0.4s_cubic-bezier(0.2,0.7,0.2,1)]"
      onSubmit={submit}
      noValidate
    >
      <button
        type="button"
        className="inline-flex items-center gap-1.75 text-[12px] text-(--ink-3) cursor-pointer mb-5.5 hover:text-(--ink-2) [&_svg]:w-3.25 [&_svg]:h-3.25"
        onClick={() => go("login")}
      >
        <ArrowBack /> Voltar
      </button>
      <div className="mb-7">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.08em] uppercase flex items-center gap-2 mb-3.5">
          <span className="w-1.25 h-1.25 rounded-full bg-(--ink-3)"></span>
          Recuperação
        </div>
        <h1
          tabIndex={-1}
          className="m-0 mb-2 outline-none text-[34px] font-extrabold tracking-tight leading-[1.05] text-(--ink) text-balance"
        >
          Esqueceu a senha?
        </h1>
        <p className="m-0 text-[14px] text-(--ink-3) leading-[1.55]">
          Sem problema. Informe seu e-mail e enviamos um link para você criar
          uma nova.
        </p>
      </div>

      <Field
        name="email"
        label="E-mail da conta"
        error={errors.email}
        icon={<MailIcon />}
        type="email"
        placeholder="voce@email.com"
        value={email}
        onChange={setEmail}
        autoComplete="email"
      />

      <SubmitButton loading={loading}>Enviar link de recuperação</SubmitButton>

      <div className="mt-5.5 text-center text-[12px] text-(--ink-4) leading-normal">
        Lembrou a senha?{" "}
        <button
          type="button"
          className="text-(--ink-3) border-b border-(--ink-4) cursor-pointer hover:text-(--ink-2)"
          onClick={() => go("login")}
        >
          Voltar ao login
        </button>
      </div>
    </form>
  );
}
