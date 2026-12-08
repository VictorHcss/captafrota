"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./charts.module.css";

export type ColumnDatum = { key: string; label: string; values: number[] };
export type ColumnSeries = { name: string; color: string };

const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 32 };
const GAP = 2; // espaço na cor da superfície entre segmentos empilhados

function niceMax(n: number): number {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

/**
 * Colunas empilhadas por dia, com tooltip ao passar o mouse/foco e tabela
 * alternativa (acessibilidade). Largura responsiva pelo contêiner.
 */
export function StackedColumns({
  data,
  series,
  title,
}: {
  data: ColumnDatum[];
  series: ColumnSeries[];
  title: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totals = data.map((d) => d.values.reduce((a, b) => a + b, 0));
  const max = niceMax(Math.max(0, ...totals));
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(24, band * 0.7));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(innerW / 64)));

  const hovered = hover === null ? null : data[hover];

  return (
    <figure className={styles.figure}>
      <div className={styles.legend} aria-hidden>
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
      <div ref={ref} className={styles.plot} onMouseLeave={() => setHover(null)}>
        <svg width={width} height={H} role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "var(--viz-axis)" : "var(--viz-grid)"}
                strokeWidth={1}
              />
              <text x={PAD.left - 6} y={y(t) + 4} className={styles.tick} textAnchor="end">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            let acc = 0;
            const segs = d.values
              .map((v, si) => ({ v, si }))
              .filter((s) => s.v > 0);
            return (
              <g key={d.key}>
                {/* alvo de hover maior que a barra */}
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={innerH}
                  fill={hover === i ? "var(--viz-grid)" : "transparent"}
                  opacity={0.6}
                  onMouseEnter={() => setHover(i)}
                />
                {segs.map(({ v, si }, k) => {
                  const top = k === segs.length - 1;
                  const y0 = y(acc);
                  acc += v;
                  const y1 = y(acc);
                  const h = Math.max(0, y0 - y1 - (k > 0 ? GAP : 0));
                  const yTop = y1;
                  const r = top ? Math.min(4, barW / 2, h) : 0;
                  const x = cx - barW / 2;
                  // Topo arredondado (4px) só no segmento do fim; base reta.
                  const path = `M${x},${yTop + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${
                    x + barW - r
                  } Q${x + barW},${yTop} ${x + barW},${yTop + r} V${yTop + h} Z`;
                  return (
                    <path
                      key={si}
                      d={path}
                      fill={series[si].color}
                      pointerEvents="none"
                    />
                  );
                })}
                {i % labelEvery === 0 && (
                  <text x={cx} y={H - 8} className={styles.tick} textAnchor="middle">
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hovered && hover !== null && (
          <div
            className={styles.tooltip}
            style={{
              left: Math.min(
                width - 170,
                Math.max(0, PAD.left + band * hover + band / 2 - 80),
              ),
            }}
            role="status"
          >
            <strong>{hovered.label}</strong>
            {series.map((s, si) => (
              <span key={s.name}>
                <i style={{ background: s.color }} /> {s.name}
                <b>{hovered.values[si]}</b>
              </span>
            ))}
            <span className={styles.tooltipTotal}>
              Total <b>{totals[hover]}</b>
            </span>
          </div>
        )}
      </div>
      <details className={styles.tableView}>
        <summary>Ver como tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Dia</th>
              {series.map((s) => (
                <th key={s.name}>{s.name}</th>
              ))}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={d.key}>
                <td>{d.label}</td>
                {d.values.map((v, si) => (
                  <td key={si}>{v}</td>
                ))}
                <td>{totals[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
