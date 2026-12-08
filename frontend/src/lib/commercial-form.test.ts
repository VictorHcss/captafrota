import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_FORM_FIELDS,
  type CommercialField,
  definitionProblems,
  groupBySection,
  parseCommercialForm,
  toFieldText,
} from "./commercial-form";

const SAMPLE: CommercialField[] = [
  {
    name: "frota",
    label: "Veículos na frota",
    type: "number",
    required: true,
    section: "Perfil",
  },
  {
    name: "segmento",
    label: "Segmento",
    type: "select",
    options: ["Transporte", "Agro"],
    section: "Perfil",
  },
  {
    name: "usa_cartao",
    label: "Já usa cartão frota?",
    type: "checkbox",
    section: "Hoje",
  },
  { name: "obs", label: "Observações", type: "textarea" },
];

function fd(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

describe("ficha comercial", () => {
  it("a definição em uso é válida", () => {
    expect(definitionProblems(COMMERCIAL_FORM_FIELDS)).toEqual([]);
  });

  it("aponta problemas na definição", () => {
    expect(
      definitionProblems([
        { name: "Nome Ruim", label: "x", type: "text" },
        { name: "a", label: "x", type: "select" },
        { name: "a", label: "y", type: "text" },
      ]),
    ).toEqual(['Nome inválido: "Nome Ruim"', '"a" sem opções', 'Nome repetido: "a"']);
  });

  it("converte os tipos e trata vazios", () => {
    const r = parseCommercialForm(
      SAMPLE,
      fd({ frota: "1.250", segmento: "Agro", usa_cartao: "on" }),
    );
    expect(r).toEqual({
      values: { frota: 1250, segmento: "Agro", usa_cartao: true, obs: null },
    });
    const decimal = parseCommercialForm(SAMPLE, fd({ frota: "12,5" }));
    expect("values" in decimal && decimal.values.frota).toBe(12.5);
  });

  it("recusa obrigatório vazio, número inválido e opção fora da lista", () => {
    expect(parseCommercialForm(SAMPLE, fd({}))).toEqual({
      error: 'Preencha "Veículos na frota".',
    });
    expect(parseCommercialForm(SAMPLE, fd({ frota: "abc" }))).toEqual({
      error: '"Veículos na frota" precisa ser um número.',
    });
    expect(parseCommercialForm(SAMPLE, fd({ frota: "3", segmento: "Outro" }))).toEqual({
      error: 'Escolha uma opção válida em "Segmento".',
    });
  });

  it("agrupa por seção e repreenche valores salvos", () => {
    expect(groupBySection(SAMPLE).map((g) => [g.section, g.fields.length])).toEqual([
      ["Perfil", 2],
      ["Hoje", 1],
      [undefined, 1],
    ]);
    expect([toFieldText(3), toFieldText(true), toFieldText(false), toFieldText(null)]).toEqual([
      "3",
      "on",
      "",
      "",
    ]);
  });
});
