/**
 * Ficha comercial da empresa — o formulário que a equipe comercial preenche.
 *
 * COMO PREENCHER QUANDO O MODELO CHEGAR
 * Adicione um item em `COMMERCIAL_FORM_FIELDS` para cada pergunta do formulário. Não precisa
 * mexer no banco: as respostas ficam em `companies.commercial_form` como {name: valor}.
 *
 *   { name: "frota_veiculos", label: "Quantos veículos na frota?", type: "number", required: true }
 *   { name: "segmento", label: "Segmento", type: "select", options: ["Transporte", "Construção"] }
 *   { name: "observacoes", label: "Observações", type: "textarea", section: "Fechamento" }
 *
 * Regras: `name` em minúsculas, sem acento nem espaço (a-z, 0-9, _), começando por letra,
 * e NUNCA renomeado depois que houver respostas (as respostas antigas ficam com o nome antigo).
 */

export type CommercialFieldType =
  "text" | "textarea" | "number" | "date" | "select" | "checkbox" | "email" | "phone";

export interface CommercialField {
  name: string;
  label: string;
  type: CommercialFieldType;
  required?: boolean;
  /** Opções do `select`. */
  options?: string[];
  /** Texto de ajuda abaixo do campo. */
  hint?: string;
  /** Título do bloco: campos seguidos com o mesmo `section` ficam juntos. */
  section?: string;
}

/** Aguardando o modelo de formulário do comercial. Enquanto vazio, a ficha mostra um aviso. */
export const COMMERCIAL_FORM_FIELDS: CommercialField[] = [];

export type CommercialValue = string | number | boolean | null;

const NAME = /^[a-z][a-z0-9_]{0,49}$/;

/** Confere a definição (nomes válidos e únicos, select com opções). Usado nos testes. */
export function definitionProblems(fields: CommercialField[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const f of fields) {
    if (!NAME.test(f.name)) problems.push(`Nome inválido: "${f.name}"`);
    if (seen.has(f.name)) problems.push(`Nome repetido: "${f.name}"`);
    seen.add(f.name);
    if (f.type === "select" && !f.options?.length) problems.push(`"${f.name}" sem opções`);
  }
  return problems;
}

/**
 * Lê o formulário enviado e converte cada campo para o tipo certo.
 * Devolve os valores para a API ou a primeira mensagem de erro.
 */
export function parseCommercialForm(
  fields: CommercialField[],
  formData: FormData,
): { values: Record<string, CommercialValue> } | { error: string } {
  const values: Record<string, CommercialValue> = {};
  for (const f of fields) {
    if (f.type === "checkbox") {
      values[f.name] = formData.get(f.name) === "on";
      continue;
    }
    const raw = String(formData.get(f.name) ?? "").trim();
    if (!raw) {
      if (f.required) return { error: `Preencha "${f.label}".` };
      values[f.name] = null;
      continue;
    }
    if (f.type === "number") {
      const n = Number(raw.replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(n)) return { error: `"${f.label}" precisa ser um número.` };
      values[f.name] = n;
    } else if (f.type === "select" && !f.options?.includes(raw)) {
      return { error: `Escolha uma opção válida em "${f.label}".` };
    } else {
      values[f.name] = raw;
    }
  }
  return { values };
}

/** Valores salvos → texto para repreencher os campos. */
export function toFieldText(value: CommercialValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "on" : "";
  return String(value);
}

/** Agrupa campos seguidos pelo `section`. */
export function groupBySection(fields: CommercialField[]) {
  const groups: { section?: string; fields: CommercialField[] }[] = [];
  for (const f of fields) {
    const last = groups.at(-1);
    if (last && last.section === f.section) last.fields.push(f);
    else groups.push({ section: f.section, fields: [f] });
  }
  return groups;
}
