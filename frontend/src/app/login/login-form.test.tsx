import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/auth", () => ({ login: vi.fn() }));

import { LoginForm } from "./login-form";

describe("LoginForm", () => {
  it("envia os campos e mostra o erro retornado pela action", async () => {
    const action = vi.fn(async (_prev: unknown, fd: FormData) => ({
      error: "E-mail ou senha inválidos.",
      email: String(fd.get("email")),
    }));
    render(<LoginForm action={action} />);

    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.com.br");
    await userEvent.type(screen.getByLabelText("Senha"), "segredo123");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha inválidos.");
    const formData = action.mock.calls[0][1];
    expect(formData.get("email")).toBe("ana@exemplo.com.br");
    expect(formData.get("password")).toBe("segredo123");
    // O e-mail continua preenchido após o erro.
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@exemplo.com.br");
  });
});
