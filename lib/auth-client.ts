import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "./auth";

export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL,
  sessionOptions: { refetchOnWindowFocus: false },
  plugins: [inferAdditionalFields<typeof auth>()],
});

export const { signIn, signUp, signOut } = authClient;

export async function refreshSession() {
  await authClient
    .getSession({ query: { disableCookieCache: true } })
    .catch(() => null);
}
