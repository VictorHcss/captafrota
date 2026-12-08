/**
 * CNPJ numérico e alfanumérico (Receita Federal, a partir de jul/2026).
 * Mesmo algoritmo de backend/app/core/cnpj.py: valor do caractere = código ASCII − 48.
 */

const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function normalizeCnpj(value: string): string {
  return value.replace(/[\s./-]/g, "").toUpperCase();
}

function dv(chars: string, weights: number[]): number {
  const total = weights.reduce((sum, w, i) => sum + (chars.charCodeAt(i) - 48) * w, 0);
  const r = total % 11;
  return r < 2 ? 0 : 11 - r;
}

export function isValidCnpj(value: string): boolean {
  const c = normalizeCnpj(value);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c) || new Set(c).size === 1) return false;
  const d1 = dv(c.slice(0, 12), W1);
  const d2 = dv(c.slice(0, 12) + d1, W2);
  return c.slice(12) === `${d1}${d2}`;
}

export function formatCnpj(value: string): string {
  const c = normalizeCnpj(value);
  if (c.length !== 14) return value;
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}
