"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { loginHref } from "@/lib/links";
import { GoogleMark, Loader } from "./icons";
import { OFFLINE, authErrorMessage } from "./errors";

export const GOOGLE_FAILED = "Não deu pra entrar com o Google agora.";

export default function GoogleButton({
  next,
  label,
  signUp = false,
  allowed,
  onError,
}: {
  next: string | null;
  label: string;
  signUp?: boolean;
  allowed?: () => boolean;
  onError: (message: string) => void;
}) {
  const [loading, setLoading] = useState(false);

  const go = async () => {
    if (allowed && !allowed()) return;
    setLoading(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: next ?? "/",
        errorCallbackURL: loginHref(next ?? "/"),
        requestSignUp: signUp,
      });
      if (!error) return;
      onError(authErrorMessage(error, GOOGLE_FAILED));
    } catch {
      onError(OFFLINE);
    }
    setLoading(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={go}
        disabled={loading}
        aria-busy={loading}
        className="w-full h-12 rounded-[10px] bg-white text-[#433e12] text-[14px] font-semibold border border-[rgba(var(--ink-rgb),0.18)] flex items-center justify-center gap-2.5 transition-[transform,box-shadow] duration-100 hover:enabled:-translate-y-px hover:enabled:shadow-[0_10px_20px_-14px_rgba(var(--shadow-rgb),0.5)] disabled:opacity-60 cursor-pointer [&_svg]:w-4.5 [&_svg]:h-4.5"
      >
        {loading ? <Loader className="animate-spin" /> : <GoogleMark />}
        {label}
      </button>
      <div className="my-5 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.08em] text-(--ink-4)">
        <span className="h-px flex-1 bg-[rgba(var(--ink-rgb),0.12)]" />
        ou com e-mail
        <span className="h-px flex-1 bg-[rgba(var(--ink-rgb),0.12)]" />
      </div>
    </>
  );
}
