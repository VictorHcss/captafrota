import { describe, expect, it } from "vitest";
import { errorDetailToMessage } from "./api";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "./cnpj";
import { formValues, optional } from "./form";
import { isActivePath, navItemsFor } from "./nav";
import { isUuid } from "./download";
import { assignableRoles, isStationRole } from "./roles";

describe("cnpj (mesmos casos do backend)", () => {
  it.each(["11.222.333/0001-81", "11222333000181", "12.ABC.345/01DE-35", "12abc34501de35"])(
    "válido: %s",
    (v) => expect(isValidCnpj(v)).toBe(true),
  );

  it.each(["11.222.333/0001-82", "00000000000000", "1122233300018", "12.ABC.345/01DE-3A", ""])(
    "inválido: %s",
    (v) => expect(isValidCnpj(v)).toBe(false),
  );

  it("normaliza e formata", () => {
    expect(normalizeCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatCnpj("123")).toBe("123");
  });
});

describe("navegação por perfil", () => {
  const hrefs = (role: Parameters<typeof navItemsFor>[0]) => navItemsFor(role).map((i) => i.href);

  it("admin vê tudo", () => {
    expect(hrefs("admin")).toEqual([
      "/",
      "/comercial",
      "/captacoes",
      "/empresas",
      "/indicadores",
      "/postos",
      "/usuarios",
      "/configuracoes/funil",
    ]);
  });
  it("vendedor vê captações e empresas, não administração", () => {
    expect(hrefs("vendedor")).toEqual(["/", "/comercial", "/captacoes", "/empresas"]);
  });
  it("gerente de posto vê a própria equipe, sem comercial", () => {
    expect(hrefs("gerente_posto")).toEqual(["/", "/captacoes", "/usuarios"]);
  });
  it("frentista vê painel e captações", () => {
    expect(hrefs("frentista")).toEqual(["/", "/captacoes"]);
  });
  it("marca a rota ativa incluindo subrotas", () => {
    expect(isActivePath("/empresas/123", "/empresas")).toBe(true);
    expect(isActivePath("/empresas", "/")).toBe(false);
    expect(isActivePath("/", "/")).toBe(true);
  });
});

describe("perfis", () => {
  it("gerente de posto só atribui perfis da equipe; admin atribui todos", () => {
    expect(assignableRoles("gerente_posto")).toEqual([
      "chefe_escritorio",
      "chefe_pista",
      "frentista",
    ]);
    expect(assignableRoles("admin")).toHaveLength(7);
  });

  it("menu de cada perfil do posto", () => {
    expect(navItemsFor("chefe_pista").map((i) => i.href)).toEqual(["/", "/captacoes"]);
    expect(navItemsFor("chefe_escritorio").map((i) => i.href)).toEqual(["/", "/captacoes"]);
    expect(navItemsFor("gerente_comercial").map((i) => i.href)).toEqual([
      "/",
      "/comercial",
      "/captacoes",
      "/empresas",
      "/indicadores",
    ]);
  });

  it("valida ids antes de repassar downloads", () => {
    expect(isUuid("9e5ca599-078d-4d69-8a11-7ab246317ed5")).toBe(true);
    expect(isUuid("../../etc/passwd")).toBe(false);
  });
});

describe("helpers", () => {
  it("converte erros de validação do FastAPI", () => {
    expect(errorDetailToMessage("Já existe.", "x")).toBe("Já existe.");
    expect(
      errorDetailToMessage([{ loc: ["body", "cnpj"], msg: "Value error, CNPJ inválido." }], "x"),
    ).toBe("CNPJ inválido.");
    expect(errorDetailToMessage(null, "fallback")).toBe("fallback");
  });

  it("lê FormData ignorando campos internos e trata vazios", () => {
    const fd = new FormData();
    fd.set("name", "  Posto  ");
    fd.set("city", "   ");
    fd.set("$ACTION_ID_abc", "x");
    const values = formValues(fd);
    expect(values).toEqual({ name: "  Posto  ", city: "   " });
    expect(optional(values, "name")).toBe("Posto");
    expect(optional(values, "city")).toBeNull();
  });

  it("perfis de posto", () => {
    expect(isStationRole("chefe_pista")).toBe(true);
    expect(isStationRole("vendedor")).toBe(false);
  });
});
