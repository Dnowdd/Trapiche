// pg already reads these modes as verify-full, but logs a security warning on every cold start.
export const strictSsl = (url: string | undefined) =>
  url?.includes("uselibpqcompat")
    ? url
    : url?.replace(
        /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/,
        "$1verify-full",
      );
