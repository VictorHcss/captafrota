import { describe, expect, it } from "vitest";
import { roleLabel } from "./roles";
import { validateLogin } from "./validation";

describe("validateLogin", () => {
  it("normaliza o e-mail", () => {
    expect(validateLogin("  Ana@Exemplo.com.br ", "segredo")).toEqual({
      ok: true,
      data: { email: "ana@exemplo.com.br", password: "segredo" },
    });
  });

  it("exige e-mail e senha", () => {
    expect(validateLogin("", "x")).toEqual({ ok: false, error: "Informe e-mail e senha." });
    expect(validateLogin("a@b.com", null)).toEqual({ ok: false, error: "Informe e-mail e senha." });
  });

  it("rejeita e-mail malformado", () => {
    expect(validateLogin("sem-arroba", "x")).toEqual({ ok: false, error: "E-mail inválido." });
  });
});

describe("roleLabel", () => {
  it("traduz perfis conhecidos e preserva desconhecidos", () => {
    expect(roleLabel("chefe_pista")).toBe("Chefe de pista");
    expect(roleLabel("outro")).toBe("outro");
  });
});
