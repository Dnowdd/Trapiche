export interface ProfileParams {
  tab?: string;
  status?: string | null;
  tag?: string | null;
  busca?: string;
  ordem?: string;
  livro?: string | null;
  ano?: number | null;
  nota?: number | null;
  pagina?: number;
  historico?: number;
  entradas?: number;
  visitante?: string;
}

export function profileHref(handle: string, params: ProfileParams) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value != null && value !== "" && !(key === "pagina" && value === 1))
      query.set(key, String(value));
  return `/u/${handle}?${query}`;
}
