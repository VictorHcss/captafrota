import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmButton } from "./confirm-button";
import { FormStatus } from "./form-status";
import { Toaster, toast } from "./toaster";

describe("Toaster", () => {
  it("mostra avisos disparados de qualquer lugar e permite fechar", async () => {
    render(<Toaster />);
    act(() => toast.success("Posto criado."));
    expect(await screen.findByRole("status")).toHaveTextContent("Posto criado.");
    act(() => toast.error("Falhou."));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falhou.");

    await userEvent.click(screen.getAllByRole("button", { name: "Fechar aviso" })[0]);
    expect(screen.queryByText("Posto criado.")).not.toBeInTheDocument();
  });

  it("some sozinho depois de alguns segundos", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => toast.info("Temporário"));
    expect(screen.getByText("Temporário")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4100));
    expect(screen.queryByText("Temporário")).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("FormStatus", () => {
  it("mostra erro inline e sucesso inline + aviso flutuante", async () => {
    const { rerender } = render(
      <>
        <Toaster />
        <FormStatus state={{ error: "CNPJ inválido." }} />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("CNPJ inválido.");

    rerender(
      <>
        <Toaster />
        <FormStatus state={{ ok: "Salvo." }} />
      </>,
    );
    const statuses = await screen.findAllByRole("status");
    expect(statuses.map((s) => s.textContent)).toEqual(expect.arrayContaining(["Salvo."]));
  });
});

describe("ConfirmButton", () => {
  it("só executa a ação depois de confirmar", async () => {
    const action = vi.fn(async () => ({ ok: "Excluída." }));
    render(
      <ConfirmButton
        label="Excluir"
        title="Excluir empresa?"
        description="Não pode ser desfeito."
        confirmLabel="Excluir definitivamente"
        action={action}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(action).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Excluir definitivamente", hidden: true }));
    expect(action).toHaveBeenCalledOnce();
  });

  it("mostra o erro da ação sem fechar a confirmação", async () => {
    const action = vi.fn(async () => ({ error: "A empresa tem captações." }));
    render(
      <ConfirmButton
        label="Excluir"
        title="Excluir?"
        description="…"
        confirmLabel="Confirmar"
        action={action}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar", hidden: true }));
    expect(await screen.findByText("A empresa tem captações.")).toBeInTheDocument();
  });
});
