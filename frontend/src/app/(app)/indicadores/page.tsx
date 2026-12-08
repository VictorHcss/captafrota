import { ChartColumn, Filter, Fuel, Medal, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarList } from "@/components/charts/bar-list";
import { StackedColumns } from "@/components/charts/stacked-columns";
import chart from "@/components/charts/charts.module.css";
import {
  StatTile,
  formatDays,
  formatHours,
  formatPercent,
} from "@/components/charts/stat-tile";
import { CardHeader, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { LEAD_SERIES, PERIODS, parsePeriod, periodLabel, toColumns } from "@/lib/analytics";
import { authedFetch, requireRole } from "@/lib/auth";
import { plural } from "@/lib/format";
import { ANALYTICS_ROLES, roleLabel } from "@/lib/roles";
import type { Analytics, Station } from "@/lib/types";
import styles from "./indicators.module.css";

export const metadata: Metadata = { title: "Indicadores" };

export default function IndicatorsPage({ searchParams }: PageProps<"/indicadores">) {
  return (
    <Suspense fallback={<p className={ui.muted}>Calculando indicadores…</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function first(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(ANALYTICS_ROLES);
  const sp = await searchParams;
  const days = parsePeriod(first(sp.periodo));
  const stationId = first(sp.posto);

  const params = new URLSearchParams({ days: String(days) });
  if (stationId) params.set("station_id", stationId);
  const [a, stations] = await Promise.all([
    authedFetch<Analytics>(`/api/v1/analytics?${params}`),
    authedFetch<Station[]>("/api/v1/stations"),
  ]);

  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ periodo: String(days), posto: stationId, ...changes })) {
      if (v && !(k === "periodo" && v === "30")) next.set(k, v);
    }
    const s = next.toString();
    return s ? `/indicadores?${s}` : "/indicadores";
  };
  const prevLabel = `${periodLabel(days)} anteriores`;
  const stationName = stations.find((s) => s.id === stationId);

  return (
    <>
      <PageHeader
        title="Indicadores"
        subtitle={`Captações e resultado comercial · últimos ${periodLabel(days)}${
          stationName ? ` · ${stationName.code} — ${stationName.name}` : " · toda a rede"
        }`}
      />

      <div className={styles.filters}>
        <nav className={styles.segmented} aria-label="Período">
          {PERIODS.map((p) => (
            <Link
              key={p.days}
              href={href({ periodo: String(p.days) })}
              className={p.days === days ? styles.segActive : styles.seg}
              aria-current={p.days === days ? "page" : undefined}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <form className={styles.stationFilter}>
          <input type="hidden" name="periodo" value={days} />
          <select name="posto" className={ui.input} defaultValue={stationId} aria-label="Posto">
            <option value="">Todos os postos</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <button type="submit" className={ui.buttonSecondary}>
            Aplicar
          </button>
        </form>
      </div>

      <div className={chart.tiles}>
        <StatTile
          label="Captações"
          value={a.leads.total}
          delta={{ current: a.leads.total, previous: a.leads.previous_total, period: prevLabel }}
        />
        <StatTile
          label="Empresas novas"
          value={a.leads.new_company}
          hint={`${plural(a.leads.existing_company, "já estava cadastrada", "já estavam cadastradas")}`}
        />
        <StatTile
          label="Taxa de conversão"
          value={formatPercent(a.funnel.conversion_rate)}
          hint={`${plural(a.funnel.won, "convertida", "convertidas")} · ${plural(a.funnel.lost, "perdida", "perdidas")} · ${a.funnel.open} em andamento`}
        />
        <StatTile
          label="Tempo até o 1º atendimento"
          value={formatHours(a.timing.avg_hours_to_first_action)}
          hint={
            a.timing.waiting_without_action
              ? `${plural(a.timing.waiting_without_action, "card aguardando", "cards aguardando")} atendimento`
              : "Nenhum card aguardando"
          }
        />
        <StatTile
          label="Tempo até fechar"
          value={formatDays(a.timing.avg_days_to_close)}
          hint="Da captação até convertida ou perdida"
        />
      </div>

      <section className={ui.card}>
        <CardHeader
          icon={ChartColumn}
          title="Captações no período"
          description="Por resultado da verificação de duplicidade"
        />
        <StackedColumns
          data={toColumns(a.series)}
          series={LEAD_SERIES}
          title="Captações por dia: empresas novas e já cadastradas"
        />
      </section>

      <div className={styles.grid}>
        <section className={ui.card}>
          <CardHeader
            icon={Filter}
            title="Funil comercial"
            description="Onde estão hoje os cards das captações do período"
          />
          <BarList
            label="Cards por etapa"
            items={a.funnel.stages.map((s) => ({
              key: s.stage_id,
              label: (
                <span className={ui.primaryCell}>
                  <span className={styles.dot} style={{ background: s.color }} aria-hidden />
                  {s.name}
                </span>
              ),
              value: s.count,
              color: s.color,
            }))}
          />
        </section>

        <section className={ui.card}>
          <CardHeader icon={Fuel} title="Captações por posto" description="Total e convertidas" />
          <BarList
            label="Captações por posto"
            items={a.by_station.map((s) => ({
              key: s.station_id,
              label: `${s.code} — ${s.name}`,
              value: s.total,
              extra: s.won ? `${s.won} conv.` : undefined,
            }))}
            empty="Nenhum posto cadastrado."
          />
        </section>
      </div>

      <div className={styles.grid}>
        <section className={ui.card}>
          <CardHeader icon={Users} title="Desempenho dos vendedores" />
          {a.sellers.length === 0 ? (
            <p className={chart.empty}>Nenhum card com responsável no período.</p>
          ) : (
            <div className={ui.tableWrap} style={{ boxShadow: "none" }}>
              <table className={`${ui.table} ${styles.numTable}`}>
                <thead>
                  <tr>
                    <th>Vendedor</th>
                    <th>Cards</th>
                    <th>Em andamento</th>
                    <th>Convertidas</th>
                    <th>Perdidas</th>
                    <th>Conversão</th>
                  </tr>
                </thead>
                <tbody>
                  {a.sellers.map((s) => (
                    <tr key={s.user_id}>
                      <td>{s.name}</td>
                      <td>{s.assigned}</td>
                      <td>{s.open}</td>
                      <td>{s.won}</td>
                      <td>{s.lost}</td>
                      <td>
                        <b>{formatPercent(s.conversion_rate)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={ui.card}>
          <CardHeader icon={Medal} title="Quem mais capta" description="Top 15 do período" />
          <BarList
            label="Captações por funcionário"
            items={a.by_creator.map((c) => ({
              key: c.user_id,
              label: (
                <span>
                  {c.name}
                  <span className={ui.sub}>
                    {c.station_code ?? "—"} · {roleLabel(c.role)}
                  </span>
                </span>
              ),
              value: c.total,
              extra: c.won ? `${c.won} conv.` : undefined,
            }))}
          />
        </section>
      </div>
    </>
  );
}
