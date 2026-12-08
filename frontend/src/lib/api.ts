import "server-only";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type ValidationItem = { loc?: (string | number)[]; msg?: string };

/** Converte o `detail` do FastAPI (string ou lista de erros de validação) em texto. */
export function errorDetailToMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const msgs = (detail as ValidationItem[])
      .map((d) => (d.msg ?? "").replace(/^Value error, /, ""))
      .filter(Boolean);
    if (msgs.length) return msgs.join(" ");
  }
  return fallback;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = init;
  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      // FormData (upload) define o próprio Content-Type com o boundary.
      ...(typeof rest.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      message = errorDetailToMessage((await res.json()).detail, res.statusText);
    } catch {
      // corpo não-JSON: mantém statusText
    }
    throw new ApiError(res.status, message);
  }
  // 204 No Content (ex.: exclusão) não tem corpo para ler.
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
