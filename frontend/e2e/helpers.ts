import { expect, request, type Page } from "@playwright/test";

/** Senha de todos os usuários da organização de demonstração (CF_DEMO_PASSWORD). */
export const PASSWORD = process.env.E2E_PASSWORD ?? "demo-cf-2026";
export const ADMIN = "admin@rede-demo.example.com";
const API = process.env.E2E_API_URL ?? "http://localhost:8000";

type DemoUser = { email: string; full_name: string; role: string; station_id: string | null };

let cache: { users: DemoUser[]; stations: { id: string; code: string }[] } | null = null;

/** Lista usuários e postos da demonstração (via API, como admin) para escolher quem testar. */
async function directory() {
  if (cache) return cache;
  const ctx = await request.newContext({ baseURL: API });
  const login = await ctx.post("/api/v1/auth/login", { data: { email: ADMIN, password: PASSWORD } });
  expect(login.ok(), "Faça o seed da demonstração antes dos testes E2E").toBeTruthy();
  const { access_token } = await login.json();
  const headers = { Authorization: `Bearer ${access_token}` };
  const users = (await (await ctx.get("/api/v1/users", { headers })).json()) as DemoUser[];
  const stations = await (await ctx.get("/api/v1/stations", { headers })).json();
  await ctx.dispose();
  cache = { users, stations };
  return cache;
}

/** Primeiro usuário ativo do perfil (no posto D01, para perfis de posto). */
export async function userWithRole(role: string): Promise<DemoUser> {
  const { users, stations } = await directory();
  const d01 = stations.find((s) => s.code === "D01")?.id;
  // Ignora usuários criados pelos próprios testes (e2e.*), que têm outra senha.
  const found = users.find(
    (u) =>
      u.role === role &&
      !u.email.startsWith("e2e.") &&
      (u.station_id === null || u.station_id === d01),
  );
  if (!found) throw new Error(`Sem usuário de demonstração com perfil ${role}`);
  return found;
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** CNPJ válido e aleatório (mesmo algoritmo da Receita usado no sistema). */
export function randomCnpj(): string {
  const base = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join("") + "0001";
  const dv = (s: string, w: number[]) => {
    const r = w.reduce((acc, wi, i) => acc + (s.charCodeAt(i) - 48) * wi, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = dv(base + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return base + d1 + d2;
}
