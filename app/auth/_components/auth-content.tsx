"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { safeNext } from "@/lib/links";
import { HANDLE_RULE, cleanHandle, validHandle } from "@/lib/handle-rule";
import Logo from "@/components/shared/logo";
import { SUPPORT_EMAIL } from "@/lib/contact";
import Poster from "./poster";
import LoginForm from "./login-form";
import RegisterForm from "./register-form";
import ForgotForm from "./forgot-form";
import ResetForm from "./reset-form";
import SentCard from "./sent-card";
import { scorePassword } from "./password-strength";
import { OFFLINE, authErrorField, authErrorMessage } from "./errors";
import {
  FIELDS,
  type AuthErrors,
  type AuthMode,
  type FieldName,
  type SentContext,
} from "./types";
import { authClient } from "@/lib/auth-client";
import type { Book } from "@/lib/types/book";
import GoogleButton, { GOOGLE_FAILED } from "./google-button";

const WEAK_PASSWORD =
  "Escolha uma senha mais forte: 8+ caracteres e pelo menos dois entre maiúscula e minúscula, número e símbolo.";

const TERMS =
  "Aceite os Termos de uso e a Política de Privacidade para continuar.";

const switchCls =
  "text-(--ink-2) font-semibold border-b-[1.5px] border-(--yellow-deep) pb-px cursor-pointer hover:border-(--ink-2)";

const isEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());
const isStrong = (pw: string) => pw.length >= 8 && scorePassword(pw) >= 3;

interface AuthContentProps {
  books: Book[];
  googleEnabled: boolean;
}

export default function AuthContent({
  books,
  googleEnabled,
}: AuthContentProps) {
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"));

  const [mode, setMode] = useState<AuthMode>(() => {
    if (searchParams.get("token")) return "reset";
    const m = searchParams.get("mode");
    return m === "register" || m === "forgot" ? m : "login";
  });
  const [sentContext, setSentContext] = useState<SentContext>("forgot");
  const [errors, setErrors] = useState<AuthErrors>(() => {
    const code = searchParams.get("error");
    return code ? { form: authErrorMessage({ code }, GOOGLE_FAILED) } : {};
  });
  const [unverified, setUnverified] = useState(false);
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [agree, setAgree] = useState(false);
  const [remember, setRemember] = useState(true);

  const panel = useRef<HTMLDivElement>(null);
  const shownMode = useRef(mode);

  useEffect(() => {
    if (shownMode.current === mode) return;
    shownMode.current = mode;
    panel.current?.querySelector("h1")?.focus();
  }, [mode]);

  useEffect(() => {
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const score = scorePassword(pw);
  const go = (m: AuthMode) => {
    setMode(m);
    setErrors({});
    setUnverified(false);
  };
  const edit =
    <T,>(field: FieldName, set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

  const validate = (): AuthErrors => {
    const found: AuthErrors = {};
    if (mode === "register") {
      if (!name.trim()) found.name = "Informe seu nome.";
      if (!validHandle(cleanHandle(handle))) found.handle = HANDLE_RULE;
      if (!agree) found.agree = TERMS;
    }
    if (mode !== "reset") {
      if (!email.trim()) found.email = "Informe seu e-mail.";
      else if (!isEmail(email))
        found.email = authErrorMessage({ code: "INVALID_EMAIL" }, "");
    }
    if (mode === "login" && !pw) found.password = "Informe sua senha.";
    if ((mode === "register" || mode === "reset") && !isStrong(pw))
      found.password = WEAK_PASSWORD;
    if (mode === "reset" && pw !== pw2)
      found.confirm = "As senhas não conferem.";
    return found;
  };

  const reject = (form: HTMLFormElement, found: AuthErrors) => {
    setErrors(found);
    const first = FIELDS.find((f) => found[f]);
    if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const resendVerification = async (): Promise<boolean> => {
    setLoading(true);
    try {
      const { error } = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: next ?? "/",
      });
      if (error) {
        setErrors({
          form: authErrorMessage(error, "Não foi possível reenviar o e-mail."),
        });
        return false;
      }
      setUnverified(false);
      setErrors({});
      setSentContext("verify");
      setMode("sent");
      return true;
    } catch {
      setErrors({ form: OFFLINE });
      return false;
    } finally {
      setLoading(false);
    }
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const refuse = (
      error: { code?: string; status?: number },
      fallback: string,
    ) =>
      reject(form, {
        [authErrorField(error) ?? "form"]: authErrorMessage(error, fallback),
      });
    let leaving = false;
    const enter = () => {
      leaving = true;
      window.location.assign(next ?? "/");
    };
    setUnverified(false);
    const invalid = validate();
    reject(form, invalid);
    if (Object.keys(invalid).length) return;
    setLoading(true);

    try {
      if (mode === "register") {
        const { data, error } = await authClient.signUp.email({
          email: email.trim(),
          password: pw,
          name: name.trim(),
          handle: cleanHandle(handle),
          callbackURL: next ?? "/",
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (error) {
          refuse(error, "Não foi possível criar a conta.");
          return;
        }
        if (data?.token) return enter();
        setSentContext("verify");
        setMode("sent");
      } else if (mode === "login") {
        const { error } = await authClient.signIn.email({
          email: email.trim(),
          password: pw,
          rememberMe: remember,
        });
        if (error) {
          setUnverified(error.code === "EMAIL_NOT_VERIFIED");
          refuse(error, "Não foi possível entrar.");
          return;
        }
        enter();
      } else if (mode === "forgot") {
        const { error } = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${window.location.origin}/auth`,
        });
        if (error) {
          refuse(error, "Não foi possível enviar o e-mail.");
          return;
        }
        setSentContext("forgot");
        setMode("sent");
      } else if (mode === "reset") {
        const token = searchParams.get("token") ?? "";
        const { error } = await authClient.resetPassword({
          newPassword: pw,
          token,
        });
        if (error) {
          refuse(error, "Não foi possível redefinir a senha.");
          return;
        }
        setSentContext("reset");
        setMode("sent");
      }
    } catch {
      setErrors({ form: OFFLINE });
    } finally {
      if (!leaving) setLoading(false);
    }
  };

  return (
    <div
      data-responsive
      className="min-h-screen w-full grid grid-cols-[1.05fr_0.95fr] bg-(--cream) overflow-hidden max-[920px]:grid-cols-1"
    >
      <Poster books={books} />

      <main
        id="conteudo"
        tabIndex={-1}
        className="flex flex-col py-8 md:py-10 px-5 sm:px-10 md:px-14 relative min-h-screen outline-none"
      >
        <div className="flex items-center justify-end gap-3 text-[13px] text-(--ink-3)">
          <Link
            prefetch={false}
            href="/"
            className="mr-auto flex shrink-0 text-(--ink-2) min-[921px]:hidden"
          >
            <Logo className="text-[21px]" />
          </Link>
          {mode === "login" && (
            <>
              <span className="max-[420px]:hidden">Ainda não tem conta?</span>
              <button
                type="button"
                className={switchCls}
                onClick={() => go("register")}
              >
                Criar conta
              </button>
            </>
          )}
          {mode === "register" && (
            <>
              <span className="max-[420px]:hidden">Já navega com a gente?</span>
              <button
                type="button"
                className={switchCls}
                onClick={() => go("login")}
              >
                Entrar
              </button>
            </>
          )}
          {(mode === "forgot" || mode === "reset" || mode === "sent") && (
            <button
              type="button"
              className={switchCls}
              onClick={() => go("login")}
            >
              Voltar ao login
            </button>
          )}
        </div>

        <div
          ref={panel}
          className="flex-1 flex flex-col justify-center max-w-100 w-full mx-auto py-7.5"
        >
          {errors.form && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 rounded-[10px] bg-red-50 border border-red-200 text-[13px] text-red-700"
            >
              {errors.form}
              {unverified && (
                <button
                  type="button"
                  onClick={resendVerification}
                  disabled={loading}
                  className="block mt-1.5 font-semibold underline underline-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Reenviar e-mail de confirmação
                </button>
              )}
            </div>
          )}

          {mode === "login" && (
            <LoginForm
              key="login"
              email={email}
              setEmail={edit("email", setEmail)}
              pw={pw}
              setPw={edit("password", setPw)}
              showPw={showPw}
              setShowPw={setShowPw}
              remember={remember}
              setRemember={setRemember}
              loading={loading}
              go={go}
              submit={submit}
              errors={errors}
              social={
                googleEnabled && (
                  <GoogleButton
                    next={next}
                    label="Entrar com Google"
                    onError={(form) => setErrors({ form })}
                  />
                )
              }
            />
          )}
          {mode === "register" && (
            <RegisterForm
              key="register"
              name={name}
              setName={edit("name", setName)}
              handle={handle}
              setHandle={edit("handle", setHandle)}
              email={email}
              setEmail={edit("email", setEmail)}
              pw={pw}
              setPw={edit("password", setPw)}
              showPw={showPw}
              setShowPw={setShowPw}
              score={score}
              agree={agree}
              setAgree={edit("agree", setAgree)}
              loading={loading}
              submit={submit}
              errors={errors}
              social={
                googleEnabled && (
                  <GoogleButton
                    next={next}
                    label="Criar conta com Google"
                    onError={(form) => setErrors({ form })}
                    note={
                      <>
                        Com o Google, você concorda com os{" "}
                        <Link
                          prefetch={false}
                          href="/termos"
                          target="_blank"
                          className="underline"
                        >
                          Termos
                        </Link>{" "}
                        e a{" "}
                        <Link
                          prefetch={false}
                          href="/privacidade"
                          target="_blank"
                          className="underline"
                        >
                          Política de Privacidade
                        </Link>
                        .
                      </>
                    }
                  />
                )
              }
            />
          )}
          {mode === "forgot" && (
            <ForgotForm
              key="forgot"
              email={email}
              setEmail={edit("email", setEmail)}
              loading={loading}
              go={go}
              submit={submit}
              errors={errors}
            />
          )}
          {mode === "reset" && (
            <ResetForm
              key="reset"
              pw={pw}
              setPw={edit("password", setPw)}
              pw2={pw2}
              setPw2={edit("confirm", setPw2)}
              showPw={showPw}
              setShowPw={setShowPw}
              showPw2={showPw2}
              setShowPw2={setShowPw2}
              score={score}
              loading={loading}
              submit={submit}
              errors={errors}
            />
          )}
          {mode === "sent" && (
            <SentCard
              key="sent"
              email={email}
              context={sentContext}
              go={go}
              onResend={resendVerification}
              loading={loading}
            />
          )}
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] text-(--ink-4) tracking-[0.06em] uppercase">
          <span>© {new Date().getFullYear()} Trapiche</span>
          <div className="flex gap-4.5">
            <Link
              prefetch={false}
              href="/termos"
              className="hover:text-(--ink-2)"
            >
              Termos
            </Link>
            <Link
              prefetch={false}
              href="/privacidade"
              className="hover:text-(--ink-2)"
            >
              Privacidade
            </Link>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="hover:text-(--ink-2)"
            >
              Contato
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
