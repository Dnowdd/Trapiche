export const HANDLE_RULE =
  "O usuário precisa ter de 3 a 30 caracteres: letras, números, ponto ou _.";

export const cleanHandle = (value: string) =>
  value.trim().replace(/^@/, "").toLowerCase();

export const validHandle = (handle: string) =>
  /^[a-z0-9_.]{3,30}$/.test(handle);
