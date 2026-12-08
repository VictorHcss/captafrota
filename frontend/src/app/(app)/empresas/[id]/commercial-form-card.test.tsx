import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CommercialField } from "@/lib/commercial-form";
import { CommercialFormCard } from "./commercial-form-card";

const FIELDS: CommercialField[] = [
  { name: "frota", label: "Veículos na frota", type: "number", section: "Perfil" },
  { name: "segmento", label: "Segmento", type: "select", options: ["Transporte", "Agro"] },
];

describe("CommercialFormCard", () => {
  it("sem campos definidos, mostra o aviso de formulário em definição", () => {
    render(<CommercialFormCard fields={[]} saved={{}} updatedAt={null} action={vi.fn()} />);
    expect(screen.getByText("Formulário em definição")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Salvar ficha" })).not.toBeInTheDocument();
  });

  it("mostra os campos com os valores salvos e envia o formulário", async () => {
    const action = vi.fn(async () => ({ ok: "Ficha comercial salva." }));
    render(
      <CommercialFormCard
        fields={FIELDS}
        saved={{ frota: 12, segmento: "Agro" }}
        updatedAt={null}
        action={action}
      />,
    );
    expect(screen.getByText("Perfil")).toBeInTheDocument();
    expect(screen.getByLabelText("Veículos na frota")).toHaveValue("12");
    expect(screen.getByLabelText("Segmento")).toHaveValue("Agro");

    await userEvent.clear(screen.getByLabelText("Veículos na frota"));
    await userEvent.type(screen.getByLabelText("Veículos na frota"), "15");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));

    const formData = (action.mock.calls[0] as unknown as [unknown, FormData])[1];
    expect(formData.get("frota")).toBe("15");
    expect(formData.get("segmento")).toBe("Agro");
  });
});
