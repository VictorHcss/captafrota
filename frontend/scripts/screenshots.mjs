/**
 * Gera capturas das telas principais em docs/telas/ (documentação visual).
 *
 *   node scripts/screenshots.mjs
 *
 * Requer o sistema rodando (API :8000, frontend :3000) e a demonstração carregada.
 */
import { chromium } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const API = process.env.E2E_API_URL ?? "http://localhost:8000";
const PASSWORD = process.env.E2E_PASSWORD ?? "demo-cf-2026";
const ADMIN = "admin@rede-demo.example.com";
const OUT = new URL("../../docs/telas/", import.meta.url);

async function token(email) {
  const r = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return (await r.json()).access_token;
}

async function pickUsers() {
  const h = { Authorization: `Bearer ${await token(ADMIN)}` };
  const users = await (await fetch(`${API}/api/v1/users`, { headers: h })).json();
  const stations = await (await fetch(`${API}/api/v1/stations`, { headers: h })).json();
  const d01 = stations.find((s) => s.code === "D01").id;
  const pick = (role) =>
    users.find((u) => u.role === role && !u.email.startsWith("e2e.") && (!u.station_id || u.station_id === d01)).email;
  return { gerente: pick("gerente_posto"), frentista: pick("frentista"), vendedor: pick("vendedor") };
}

async function session(browser, email, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: "pt-BR", colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(`${BASE}/`);
  return { ctx, page };
}

async function shot(page, name, { full = false } = {}) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
  // Esconde o botão de desenvolvimento do Next.js.
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await page.screenshot({ path: new URL(`${name}.png`, OUT).pathname.replace(/^\/(\w:)/, "$1"), fullPage: full });
  console.log("✔", name);
}

const browser = await chromium.launch();
const who = await pickUsers();

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await shot(page, "01-login");
  await ctx.close();
}
{
  const { ctx, page } = await session(browser, ADMIN);
  await shot(page, "02-painel-admin");
  await page.goto(`${BASE}/comercial`);
  await shot(page, "03-caixa-de-entrada");
  await page.getByRole("region", { name: /^Novas captações/ }).getByRole("button").first().click();
  await page.getByRole("dialog").getByText("Indicado por").waitFor();
  await shot(page, "04-card-detalhes");
  await page.goto(`${BASE}/indicadores?periodo=90`);
  await shot(page, "05-indicadores", { full: true });
  await page.goto(`${BASE}/empresas`);
  await shot(page, "06-empresas");
  await page.locator("tbody a").first().click();
  await page.locator("#documentos").scrollIntoViewIfNeeded();
  await shot(page, "07-empresa-documentos", { full: true });
  await ctx.close();
}
{
  const { ctx, page } = await session(browser, who.gerente);
  await shot(page, "08-painel-gerente-posto", { full: true });
  await page.goto(`${BASE}/usuarios`);
  await shot(page, "09-minha-equipe");
  await ctx.close();
}
{
  const { ctx, page } = await session(browser, who.frentista, { width: 390, height: 844 });
  await shot(page, "10-celular-painel-frentista", { full: true });
  await page.getByRole("button", { name: "Menu" }).click();
  await shot(page, "11-celular-menu");
  await page.goto(`${BASE}/captacoes/nova`);
  await shot(page, "12-celular-nova-captacao", { full: true });
  await ctx.close();
}
await browser.close();
