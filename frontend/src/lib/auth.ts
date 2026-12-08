import "server-only";
import { redirect } from "next/navigation";
import { ApiError, apiFetch } from "./api";
import type { Role } from "./roles";
import { getSessionToken } from "./session";

export type CurrentUser = {
  id: string;
  organization_id: string;
  email: string;
  full_name: string;
  role: Role;
  station_id: string | null;
  organization: { name: string; slug: string };
};

/**
 * Data Access Layer: único ponto que lê a sessão e valida o usuário na API.
 * A checagem no proxy é apenas otimista; a autorização real acontece aqui e no backend.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const token = await getSessionToken();
  if (!token) redirect("/login");
  try {
    return await apiFetch<CurrentUser>("/api/v1/auth/me", { token });
  } catch (err) {
    // Sessão inválida: limpa o cookie antes de ir ao login (ver app/sair/route.ts).
    if (err instanceof ApiError && err.status === 401) redirect("/sair");
    throw err;
  }
}

/** Garante o perfil; quem não tem acesso volta ao painel. */
export async function requireRole(roles: readonly Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}

/** Chamada autenticada à API a partir de Server Components e Server Actions. */
export async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getSessionToken();
  if (!token) redirect("/login");
  try {
    return await apiFetch<T>(path, { ...init, token });
  } catch (err) {
    // Sessão inválida: limpa o cookie antes de ir ao login (ver app/sair/route.ts).
    if (err instanceof ApiError && err.status === 401) redirect("/sair");
    throw err;
  }
}
