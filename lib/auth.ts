import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "./db";
import { deadDomain } from "./email-domain";
import { authRateLimitStorage } from "./rate-limit";
import { emailDown } from "./emails/outage";
import { HANDLE_RULE, cleanHandle, validHandle } from "./handle-rule";
import { handleTaken, uniqueHandle } from "./handles";
import {
  sendChangeEmailConfirmation,
  sendNewEmailVerification,
  sendPasswordChanged,
  sendPasswordReset,
  sendVerificationEmail,
} from "./emails/send";

const skipEmailVerification = process.env.SKIP_EMAIL_VERIFICATION === "true";

const handleOf = (user: object) => (user as { handle?: string }).handle ?? "";

async function acceptHandle(value: unknown, userId?: string) {
  const handle = typeof value === "string" ? cleanHandle(value) : "";
  if (!validHandle(handle))
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_HANDLE",
      message: HANDLE_RULE,
    });
  if (await handleTaken(handle, userId))
    throw new APIError("BAD_REQUEST", {
      code: "HANDLE_TAKEN",
      message: `O usuário @${handle} já está em uso.`,
    });
  return handle;
}

async function acceptEmail(value: unknown) {
  if (skipEmailVerification || typeof value !== "string") return;
  const dead = await deadDomain(value);
  if (!dead) return;
  const { domain, suggestion } = dead;
  const hint = suggestion
    ? `Você quis dizer ${suggestion}?`
    : "Confira o endereço.";
  throw new APIError("BAD_REQUEST", {
    code: "INVALID_EMAIL",
    message: `O domínio “${domain}” não recebe e-mails. ${hint}`,
    domain,
    suggestion,
  });
}

const NAME_MAX = 60;

function acceptName(value: unknown) {
  const name =
    typeof value === "string"
      ? value.replace(/\p{C}/gu, "").trim().slice(0, NAME_MAX).trim()
      : "";
  if (!name)
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_NAME",
      message: "Informe seu nome.",
    });
  return name;
}

// Uploads write the column directly, so the auth routes only ever need the photo Google sends.
function isGooglePhoto(value: unknown) {
  try {
    const { protocol, hostname } = new URL(String(value));
    return protocol === "https:" && hostname === "lh3.googleusercontent.com";
  } catch {
    return false;
  }
}

const MAILED_PATHS = new Set([
  "/sign-up/email",
  "/send-verification-email",
  "/request-password-reset",
  "/change-email",
]);

// The answer is the same for every address, so it never tells who has an account.
async function requireEmail(path: string) {
  if (!MAILED_PATHS.has(path)) return;
  if (path === "/sign-up/email" && skipEmailVerification) return;
  if (!(await emailDown())) return;
  throw new APIError("SERVICE_UNAVAILABLE", {
    code: "EMAIL_DOWN",
    message:
      "Nosso envio de e-mails está fora do ar agora. Tente de novo mais tarde.",
  });
}

export const googleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  database: prismaAdapter(db, { provider: "postgresql" }),

  session: {
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: "select_account",
          disableImplicitSignUp: true,
          mapProfileToUser: async (profile) => ({
            handle: await uniqueHandle(profile.email, profile.name),
          }),
        },
      }
    : {},

  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },

  databaseHooks: {
    session: {
      create: {
        before: async (session, ctx) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { suspendedAt: true },
          });
          if (!user?.suspendedAt) return;
          if (ctx?.path?.startsWith("/callback"))
            throw ctx.redirect("/auth?error=ACCOUNT_SUSPENDED");
          throw new APIError("FORBIDDEN", {
            code: "ACCOUNT_SUSPENDED",
            message: "Essa conta está suspensa.",
          });
        },
      },
    },
    user: {
      create: {
        before: async (user) => {
          const handle = user.handle
            ? await acceptHandle(user.handle)
            : await uniqueHandle(user.email, user.name);
          return {
            data: {
              ...user,
              handle,
              name: acceptName(user.name?.trim() || handle),
              image: isGooglePhoto(user.image) ? user.image : null,
            },
          };
        },
      },
      update: {
        before: async (changes, ctx) => {
          const { handle, name, image } = changes as Record<string, unknown>;
          if (image && !isGooglePhoto(image))
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_IMAGE",
              message: "Envie a foto pela página do perfil.",
            });
          return {
            data: {
              ...(name !== undefined && { name: acceptName(name) }),
              ...(handle !== undefined && {
                handle: await acceptHandle(
                  handle,
                  ctx?.context.session?.user.id,
                ),
              }),
            },
          };
        },
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: !skipEmailVerification,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordReset({
        to: user.email,
        name: user.name,
        handle: handleOf(user) || user.email,
        url,
      });
    },
    onPasswordReset: async ({ user }) => {
      await sendPasswordChanged({ to: user.email, name: user.name }).catch(
        () => null,
      );
    },
  },

  emailVerification: {
    sendOnSignUp: !skipEmailVerification,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      const current = await db.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      });
      if (current && current.email !== user.email) {
        await sendNewEmailVerification({
          to: user.email,
          name: user.name,
          url,
        });
        return;
      }
      await sendVerificationEmail({
        to: user.email,
        name: user.name,
        handle: handleOf(user) || user.email,
        url,
      });
    },
  },

  rateLimit: {
    window: 60,
    max: 100,
    customStorage: authRateLimitStorage,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 3600, max: 6 },
      "/request-password-reset": { window: 900, max: 4 },
      "/send-verification-email": { window: 900, max: 4 },
      "/change-password": { window: 900, max: 6 },
      "/change-email": { window: 3600, max: 4 },
    },
  },

  hooks: {
    // Must run before the e-mail lookup: a repeated e-mail has to fail or pass exactly like a new one.
    before: createAuthMiddleware(async (ctx) => {
      await requireEmail(ctx.path);
      if (ctx.path === "/change-email") return acceptEmail(ctx.body?.newEmail);
      if (ctx.path !== "/sign-up/email") return;
      const typed = ctx.body?.handle;
      const handle = typed === undefined ? typed : await acceptHandle(typed);
      await acceptEmail(ctx.body?.email);
      if (handle === undefined) return;
      return { context: { body: { ...ctx.body, handle } } };
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/change-password") return;
      const user = ctx.context.newSession?.user ?? ctx.context.session?.user;
      if (!user || ctx.context.returned instanceof Error) return;
      await sendPasswordChanged({ to: user.email, name: user.name }).catch(
        () => null,
      );
    }),
  },

  user: {
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await sendChangeEmailConfirmation({
          to: user.email,
          name: user.name,
          newEmail,
          url,
        });
      },
    },
    additionalFields: {
      handle: {
        type: "string",
        required: true,
        unique: true,
        input: true,
      },
      isAdmin: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;
