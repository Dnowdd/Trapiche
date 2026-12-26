import { LockIcon } from "./icons";
import Field from "./field";
import PasswordStrength from "./password-strength";
import SubmitButton from "./submit-button";
import type { AuthErrors } from "./types";

interface ResetFormProps {
  pw: string;
  setPw: (v: string) => void;
  pw2: string;
  setPw2: (v: string) => void;
  showPw: boolean;
  setShowPw: (v: boolean) => void;
  showPw2: boolean;
  setShowPw2: (v: boolean) => void;
  score: number;
  loading: boolean;
  submit: (e: React.FormEvent<HTMLFormElement>) => void;
  errors: AuthErrors;
}

export default function ResetForm({
  pw,
  setPw,
  pw2,
  setPw2,
  showPw,
  setShowPw,
  showPw2,
  setShowPw2,
  score,
  loading,
  submit,
  errors,
}: ResetFormProps) {
  const match = pw.length > 0 && pw === pw2;
  const mismatch = pw2.length > 0 && pw !== pw2;

  return (
    <form
      className="animate-[modeIn_0.4s_cubic-bezier(0.2,0.7,0.2,1)]"
      onSubmit={submit}
      noValidate
    >
      <div className="mb-7">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.08em] uppercase flex items-center gap-2 mb-3.5">
          <span className="w-1.25 h-1.25 rounded-full bg-(--ink-3)"></span>
          Quase lá
        </div>
        <h1
          tabIndex={-1}
          className="m-0 mb-2 outline-none text-[34px] font-extrabold tracking-tight leading-[1.05] text-(--ink) text-balance"
        >
          Defina uma nova senha.
        </h1>
        <p className="m-0 text-[14px] text-(--ink-3) leading-[1.55]">
          Escolha uma senha forte que você ainda não tenha usado aqui.
        </p>
      </div>

      <Field
        name="password"
        label="Nova senha"
        error={errors.password}
        icon={<LockIcon />}
        placeholder="Nova senha"
        value={pw}
        onChange={setPw}
        toggle
        shown={showPw}
        onToggle={() => setShowPw(!showPw)}
        autoComplete="new-password"
        foot={<PasswordStrength pw={pw} score={score} />}
      />
      <Field
        name="confirm"
        label="Confirmar senha"
        error={errors.confirm}
        icon={<LockIcon />}
        placeholder="Repita a senha"
        value={pw2}
        onChange={setPw2}
        toggle
        shown={showPw2}
        onToggle={() => setShowPw2(!showPw2)}
        autoComplete="new-password"
        foot={
          <div
            className={`mt-1.75 min-h-4 text-[11px] ${mismatch ? "text-(--danger)" : "text-(--ink-2)"}`}
          >
            {errors.confirm
              ? ""
              : mismatch
                ? "As senhas não conferem"
                : match
                  ? "✓ As senhas conferem"
                  : ""}
          </div>
        }
      />

      <SubmitButton loading={loading}>Redefinir senha</SubmitButton>
    </form>
  );
}
