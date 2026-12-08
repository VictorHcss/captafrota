import type { ColumnDatum } from "@/components/charts/stacked-columns";
import type { Analytics } from "./types";

/** Séries do gráfico de captações (cores validadas para CVD nos dois temas). */
export const LEAD_SERIES = [
  { name: "Empresas novas", color: "var(--series-1)" },
  { name: "Já cadastradas", color: "var(--series-2)" },
];

export const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
  { days: 365, label: "12 meses" },
] as const;

export function parsePeriod(raw: string | undefined): number {
  const n = Number(raw);
  return PERIODS.some((p) => p.days === n) ? n : 30;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Agrupa a série diária para o gráfico: por dia até 31 dias, por semana até ~4 meses,
 * por mês acima disso. Valores: [empresas novas, já cadastradas].
 */
export function toColumns(series: Analytics["series"]): ColumnDatum[] {
  const days = series.length;
  const bucket = days <= 32 ? "day" : days <= 120 ? "week" : "month";
  const groups = new Map<string, ColumnDatum>();

  series.forEach((p, i) => {
    const [y, m, d] = p.date.split("-").map(Number);
    let key: string;
    let label: string;
    if (bucket === "day") {
      key = p.date;
      label = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
    } else if (bucket === "week") {
      const w = Math.floor(i / 7);
      key = `w${w}`;
      label = groups.get(key)?.label ?? `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
    } else {
      key = `${y}-${m}`;
      label = `${MONTHS[m - 1]}/${String(y).slice(2)}`;
    }
    const existing = groups.get(key) ?? { key, label, values: [0, 0] };
    existing.values[0] += p.new_company;
    existing.values[1] += p.total - p.new_company;
    groups.set(key, existing);
  });
  return [...groups.values()];
}

export function periodLabel(days: number): string {
  return PERIODS.find((p) => p.days === days)?.label ?? `${days} dias`;
}
