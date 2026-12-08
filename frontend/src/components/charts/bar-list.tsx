import type { ReactNode } from "react";
import styles from "./charts.module.css";

export type BarItem = {
  key: string;
  label: ReactNode;
  value: number;
  color?: string;
  /** Texto complementar à direita do valor (ex.: "3 convertidas"). */
  extra?: ReactNode;
};

/**
 * Barras horizontais em HTML: rótulo à esquerda, valor na ponta. Uma série só
 * (sem legenda); a cor por item, quando houver, acompanha a entidade (ex.: etapa).
 */
export function BarList({
  items,
  label,
  empty = "Sem dados no período.",
}: {
  items: BarItem[];
  label: string;
  empty?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className={styles.empty}>{empty}</p>;
  return (
    <ul className={styles.barList} aria-label={label}>
      {items.map((item) => (
        <li key={item.key} title={`${typeof item.label === "string" ? item.label : ""}: ${item.value}`}>
          <span className={styles.barLabel}>{item.label}</span>
          <span className={styles.barTrack}>
            <span
              className={styles.barFill}
              style={{
                width: item.value ? `max(4px, ${(item.value / max) * 100}%)` : 0,
                background: item.color ?? "var(--series-1)",
              }}
            />
          </span>
          <span className={styles.barValue}>
            <b>{item.value}</b>
            {item.extra && <span className={styles.barExtra}>{item.extra}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
