import { supabase } from "@/lib/supabase/client";

// Em produção (Vercel) a API é servida na mesma origem, sob /api (ver vercel.json).
// Em desenvolvimento local sem `vercel dev`, defina NEXT_PUBLIC_API_URL no .env.local.
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
  /** Sem resposta do servidor (offline, API fora do ar). */
  get offline() {
    return this.status === 0;
  }
}

async function token(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? null;
}

function detailMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as { msg?: string };
    return (first.msg ?? "Dados inválidos.").replace(/^Value error, /, "");
  }
  return "Não foi possível concluir a operação.";
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor.");
  }
  if (res.status === 401 && typeof window !== "undefined") {
    // Fora de componente (sem router): recarrega e o proxy leva ao login.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
  }
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      msg = detailMessage((await res.json()).detail);
    } catch {
      /* resposta sem JSON */
    }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: (path: string) => request<void>("DELETE", path),
};

/** Baixa o PDF autenticado e abre numa nova aba. */
export async function openPdf(quoteId: string) {
  const win = window.open("", "_blank");
  const t = await token();
  const res = await fetch(`${BASE}/quotes/${quoteId}/pdf`, {
    headers: t ? { Authorization: `Bearer ${t}` } : {},
  });
  if (!res.ok) {
    win?.close();
    throw new ApiError(res.status, "Não foi possível gerar o PDF.");
  }
  const url = URL.createObjectURL(await res.blob());
  if (win) win.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function qs(params: Record<string, string | number | null | undefined>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== "") s.set(k, String(v));
  }
  const out = s.toString();
  return out ? `?${out}` : "";
}
