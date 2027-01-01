import { HANDLE_RULE } from "@/lib/handle-rule";
import { SUPPORT_EMAIL } from "@/lib/contact";
import type { FieldName } from "./types";

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  INVALID_PASSWORD: "Senha incorreta.",
  EMAIL_NOT_VERIFIED:
    "Você ainda não confirmou seu e-mail. Abra o link que enviamos para entrar.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "Essa senha é longa demais.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail.",
  FAILED_TO_CREATE_USER:
    "Não foi possível criar a conta. Talvez esse usuário já esteja em uso.",
  INVALID_HANDLE: HANDLE_RULE,
  HANDLE_TAKEN: "Esse usuário já está em uso. Escolha outro.",
  INVALID_TOKEN: "Esse link de redefinição é inválido ou já foi usado.",
  TOKEN_EXPIRED: "Esse link expirou. Peça um novo.",
  EMAIL_ALREADY_VERIFIED: "Esse e-mail já foi confirmado. Você já pode entrar.",
  VALIDATION_ERROR: "Confira os campos e tente de novo.",
  MISSING_FIELD: "Preencha todos os campos.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Sua conta não tem senha cadastrada.",
  ACCOUNT_SUSPENDED: `Essa conta está suspensa. Se achar que foi um engano, escreva para ${SUPPORT_EMAIL}.`,
  signup_disabled:
    "Ainda não existe conta com esse Google. Aceite os termos abaixo e toque em “Criar conta com Google”.",
  EMAIL_IS_THE_SAME: "Esse já é o seu e-mail.",
  EMAIL_DOWN:
    "Nosso envio de e-mails está fora do ar agora. Tente de novo mais tarde.",
  INVALID_NAME: "Informe seu nome.",
};

const FIELD_OF: Record<string, FieldName> = {
  INVALID_EMAIL: "email",
  USER_ALREADY_EXISTS: "email",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email",
  INVALID_NAME: "name",
  INVALID_HANDLE: "handle",
  HANDLE_TAKEN: "handle",
  FAILED_TO_CREATE_USER: "handle",
  PASSWORD_TOO_SHORT: "password",
  PASSWORD_TOO_LONG: "password",
};

export const OFFLINE =
  "Não deu para falar com o Trapiche. Confira sua conexão e tente de novo.";

interface AuthError {
  code?: string;
  status?: number;
  message?: string;
  domain?: string;
}

export function authErrorField(error: AuthError) {
  if (error.status === 429) return undefined;
  return error.code ? FIELD_OF[error.code] : undefined;
}

export function authErrorMessage(
  error: AuthError | null | undefined,
  fallback: string,
) {
  if (error?.status === 429)
    return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (error?.code === "INVALID_EMAIL" && error.domain && error.message)
    return error.message;
  return (error?.code && MESSAGES[error.code]) || fallback;
}
