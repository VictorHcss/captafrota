import { expect, test } from "@playwright/test";
import { ADMIN, login, randomCnpj, userWithRole } from "./helpers";

/**
 * Fluxos reais de cada perfil, de ponta a ponta (navegador → Next → API → banco).
 * Cada teste entra com um usuário diferente da organização de demonstração.
 */

test.describe("Login", () => {
  test("senha errada mostra erro e mantém o e-mail", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(ADMIN);
    await page.getByLabel("Senha").fill("senha-errada");
    await page.getByRole("button", { name: "Entrar" }).click();
    // (o Next também tem um anunciador de rotas invisível com role="alert"; filtramos pelo texto)
    await expect(page.getByRole("alert").filter({ hasText: "E-mail ou senha" })).toBeVisible();
    await expect(page.getByLabel("E-mail")).toHaveValue(ADMIN);
  });

  test("sem login, páginas internas levam ao login", async ({ page }) => {
    await page.goto("/comercial");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("Frentista", () => {
  test("registra uma captação de empresa nova e acompanha", async ({ page }) => {
    const u = await userWithRole("frentista");
    await login(page, u.email);
    await expect(page.getByRole("link", { name: /Registrar nova captação/ })).toBeVisible();

    await page.getByRole("link", { name: /Registrar nova captação/ }).click();
    await page.getByLabel(/^CNPJ/).fill(randomCnpj());
    await expect(page.getByText("Empresa nova — irá para o comercial")).toBeVisible();
    await page.getByLabel(/^Razão social/).fill("Transportes E2E Fictícia LTDA");
    await page.getByRole("radio", { name: "Qualificada", exact: true }).check();
    await page.getByLabel("Nome do responsável pela frota").fill("Contato Teste");
    await page.getByLabel("Telefone secundário").fill("(41) 3333-0000");
    await page
      .getByRole("group", { name: /rodovia/ })
      .getByRole("radio", { name: "Sim" })
      .check();
    await page.getByRole("radio", { name: "Alto" }).check();
    await page.locator('input[name="doc_contrato_social"]').setInputFiles({
      name: "contrato-social.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% e2e\n%%EOF"),
    });
    await page.getByRole("button", { name: "Registrar indicação" }).click();

    await expect(page.getByText("Captação enviada ao comercial")).toBeVisible();
    await expect(page.getByText("contrato-social.pdf")).toBeVisible();
    // Os 2 CRLVs não foram anexados: ficam como pendência, sem impedir o registro.
    await expect(page.getByText(/falta 2 CRLVs do cavalo/)).toBeVisible();
    await expect(page.getByRole("term").filter({ hasText: "Grau de interesse" })).toBeVisible();
  });

  test("não acessa áreas do comercial nem da administração", async ({ page }) => {
    const u = await userWithRole("frentista");
    await login(page, u.email);
    for (const path of ["/empresas", "/comercial", "/indicadores", "/usuarios", "/postos"]) {
      await page.goto(path);
      await expect(page, `frentista não deveria ver ${path}`).toHaveURL(/\/$/);
    }
    await expect(page.getByRole("navigation", { name: "Principal" })).not.toContainText("Empresas");
  });
});

test.describe("Chefe de pista", () => {
  test("acompanha o posto e os frentistas, sem gerenciar a equipe", async ({ page }) => {
    const u = await userWithRole("chefe_pista");
    await login(page, u.email);
    await expect(page.getByText(/Chefe de pista · D01/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ranking da equipe" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Minha equipe" })).toHaveCount(0);

    await page.goto("/usuarios");
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/captacoes");
    await expect(page.getByText("Captações registradas pela equipe do seu posto.")).toBeVisible();
  });
});

test.describe("Gerente de posto", () => {
  test("cadastra a equipe só com perfis do posto", async ({ page }) => {
    const u = await userWithRole("gerente_posto");
    await login(page, u.email);
    await page.getByRole("link", { name: "Minha equipe" }).first().click();
    await expect(page.getByRole("heading", { name: "Minha equipe" })).toBeVisible();

    const roles = await page.locator('main select[name="role"]:visible option').allTextContents();
    expect(roles).toEqual(["Chefe de escritório", "Chefe de pista", "Frentista"]);
    await expect(page.locator('select[name="station_id"]')).toHaveCount(0);

    // O Next 16 mantém páginas anteriores ocultas na memória: limitamos a busca ao formulário.
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Criar usuário" }) });
    const email = `e2e.${Date.now()}@rede-demo.example.com`;
    await form.getByLabel(/Nome completo/).fill("Frentista E2E");
    await form.getByLabel(/^E-mail/).fill(email);
    await form.getByLabel(/Senha inicial/).fill("senha-e2e-123");
    await form.getByRole("button", { name: "Criar usuário" }).click();
    await expect(page.getByRole("cell", { name: new RegExp(email) })).toBeVisible();
  });
});

test.describe("Vendedor", () => {
  test("abre um card da caixa de entrada e move de etapa", async ({ page }) => {
    const u = await userWithRole("vendedor");
    await login(page, u.email);
    await page.goto("/comercial");

    const column = page.getByRole("region", { name: /^Novas captações/ });
    const card = column.getByRole("button", { name: /^Abrir / }).first();
    const company = (await card.getAttribute("aria-label"))!.replace("Abrir ", "");
    await card.click();

    const drawer = page.getByRole("dialog", { name: "Detalhes do card" });
    await expect(drawer.getByRole("heading", { name: company })).toBeVisible();
    await expect(drawer.getByText("Indicado por")).toBeVisible();

    await drawer.getByRole("combobox", { name: "Mover para" }).selectOption({ label: "Em análise" });
    await drawer.getByPlaceholder("Ex.: já é cliente desde 2024").fill("Teste E2E");
    await drawer.getByRole("button", { name: "Mover" }).click();
    await expect(drawer.getByText(/moveu de Novas captações para/)).toBeVisible();
  });
});

test.describe("Comercial — documentos da empresa", () => {
  test("envia documento, substitui e mantém histórico", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/empresas");
    await page.locator("tbody a").first().click();

    const docs = page.locator("#documentos");
    const title = `Contrato E2E ${Date.now()}`; // único por execução
    await docs.getByLabel("Categoria").selectOption("contrato_comercial");
    await docs.getByLabel("Título (opcional)").fill(title);
    await docs.locator('input[name="file"]').first().setInputFiles({
      name: "contrato-v1.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% v1\n%%EOF"),
    });
    await docs.getByRole("button", { name: "Enviar documento" }).click();
    const row = docs.getByRole("listitem").filter({ hasText: title });
    await expect(row).toContainText("v1");

    await row.getByRole("button", { name: "Nova versão" }).click();
    await row.locator('input[name="file"]').setInputFiles({
      name: "contrato-v2.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% v2\n%%EOF"),
    });
    await row.getByRole("button", { name: "Enviar nova versão" }).click();

    const updated = docs.getByRole("listitem").filter({ hasText: title });
    await expect(updated).toContainText("v2");
    await updated.getByRole("button", { name: /Histórico/ }).click();
    await expect(updated.getByRole("link", { name: /v1 · contrato-v1.pdf/ })).toBeVisible();
  });
});

test.describe("Celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("menu recolhido abre pelo botão", async ({ page }) => {
    const u = await userWithRole("frentista");
    await login(page, u.email);
    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav).toBeHidden();
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Captações" }).click();
    await expect(page).toHaveURL(/\/captacoes$/);
    await expect(nav).toBeHidden(); // fecha ao navegar
  });
});
