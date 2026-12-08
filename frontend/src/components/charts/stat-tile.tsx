import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./charts.module.css";

/**
 * Bloco de indicador: rótulo, valor e (opcional) variação contra o período anterior.
 * A cor da variação segue direção × "subir é bom"; sempre com ícone e texto.
 */
export function StatTile({
  label,
  value,
  hint,
  delta,
  upIsGood = true,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: { current: number; previous: number; period: string };
  upIsGood?: boolean;
}) {
  let deltaNode: ReactNode = null;
  if (delta) {
    const diff = delta.current - delta.previous;
    const pct = delta.previous ? Math.round((diff / delta.previous) * 100) : null;
    const good = diff === 0 ? null : diff > 0 === upIsGood;
    const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
    const text =
      diff === 0
        ? "igual"
        : pct === null
          ? `${diff > 0 ? "+" : ""}${diff}`
          : `${diff > 0 ? "+" : ""}${pct}%`;
    deltaNode = (
      <span
        className={
          good === null ? styles.deltaFlat : good ? styles.deltaGood : styles.deltaBad
        }
      >
        <Icon size={14} aria-hidden /> {text} <span className={styles.deltaPeriod}>vs {delta.period}</span>
      </span>
    );
  }
  return (
    <div className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <span className={styles.tileValue}>{value}</span>
      {deltaNode}
      {hint && <span className={styles.tileHint}>{hint}</span>}
    </div>
  );
}

export function formatPercent(rate: number | null): string {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}

export function formatHours(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1).replace(".", ",")} h`;
  return `${Math.round(hours / 24)} dias`;
}

export function formatDays(days: number | null): string {
  if (days === null) return "—";
  if (days < 1) return "< 1 dia";
  return `${days.toFixed(1).replace(".", ",")} dias`;
}
