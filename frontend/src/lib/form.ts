/** Lê os campos de texto de um FormData (ignorando os internos do Next, prefixo `$`). */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }
  return values;
}

/** Texto aparado; string vazia vira null (a API trata null como "sem valor"). */
export function optional(values: Record<string, string>, key: string): string | null {
  const v = values[key]?.trim();
  return v ? v : null;
}

export function required(values: Record<string, string>, key: string): string {
  return values[key]?.trim() ?? "";
}
