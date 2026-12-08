import { ArrowRight, ChartColumn, Inbox, Plus, Trophy, UserCog } from "lucide-react";
import Link from "next/link";
import { BarList } from "@/components/charts/bar-list";
import { StackedColumns } from "@/components/charts/stacked-columns";
import chart from "@/components/charts/charts.module.css";
import { StatTile, formatPercent } from "@/components/charts/stat-tile";
import { CardHeader, EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { LEAD_SERIES, toColumns } from "@/lib/analytics";
import { authedFetch, type CurrentUser } from "@/lib/auth";
import { plural } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import { timeAgo } from "@/lib/time";
import type { Analytics, LeadPage, Station } from "@/lib/types";
import { OutcomeBadge } from "./captacoes/outcome-badge";
import styles from "./dashboard.module.css";

type TeamMember = { id: string; full_name: string; role: string; is_active: boolean };

/**
 * Painel dos supervisores do posto (gerente, chefe de escritório, chefe de pista):
 * só o próprio posto. Mostra o desempenho da equipe e a situação das indicações, sem
 * acesso a dados de empresas nem à caixa de entrada. Só o gerente vê "Minha equipe".
 */
export async function StationManagerPanel({
  user,
  greeting,
}: {
  user: CurrentUser;
  greeting: string;
}) {
  const canManageTeam = user.role === "gerente_posto";
  const [a, recent, team, stations] = await Promise.all([
    authedFetch<Analytics>("/api/v1/analytics?days=30"),
    authedFetch<LeadPage>("/api/v1/leads?limit=8"),
    authedFetch<TeamMember[]>("/api/v1/stations/team"),
    authedFetch<Station[]>("/api/v1/stations"),
  ]);
  const station = stations.find((s) => s.id === user.station_id);
  // O chefe de pista acompanha principalmente os frentistas; o gerente, toda a equipe.
  const activeTeam = team.filter(
    (t) => t.id !== user.id && (canManageTeam || t.role === "frentista" || t.role === "chefe_pista"),
  );
  const byUser = new Map(a.by_creator.map((c) => [c.user_id, c]));
  // Toda a equipe aparece no ranking, inclusive quem ainda não captou (para engajar).
  const ranking = activeTeam
    .map((t) => ({ user: t, total: byUser.get(t.id)?.total ?? 0, won: byUser.get(t.id)?.won ?? 0 }))
    .sort((x, y) => y.total - x.total || x.user.full_name.localeCompare(y.user.full_name));
  const inProgress = a.funnel.open;

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user.full_name.split(" ")[0]}`}
        subtitle={
          station
            ? `${roleLabel(user.role)} · ${station.code} — ${station.name} · últimos 30 dias`
            : `${roleLabel(user.role)} · últimos 30 dias`
        }
        actions={
          <>
            {canManageTeam && (
              <Link href="/usuarios" className={ui.buttonSecondary}>
                <UserCog size={16} aria-hidden /> Minha equipe
              </Link>
            )}
            <Link href="/captacoes/nova" className={ui.button}>
              <Plus size={17} aria-hidden /> Nova captação
            </Link>
          </>
        }
      />

      <div className={chart.tiles}>
        <StatTile
          label="Captações do posto"
          value={a.leads.total}
          delta={{
            current: a.leads.total,
            previous: a.leads.previous_total,
            period: "30 dias anteriores",
          }}
        />
        <StatTile
          label="Empresas novas"
          value={a.leads.new_company}
          hint={plural(a.leads.existing_company, "já era cadastrada", "já eram cadastradas")}
        />
        <StatTile
          label="Convertidas em clientes"
          value={a.funnel.won}
          hint={`Conversão ${formatPercent(a.funnel.conversion_rate)} das finalizadas`}
        />
        <StatTile
          label="Em andamento no comercial"
          value={inProgress}
          hint={plural(a.funnel.lost, "não seguiu", "não seguiram")}
        />
      </div>

      <div className={styles.grid}>
        <section className={ui.card}>
          <CardHeader
            icon={Trophy}
            title="Ranking da equipe"
            description="Captações nos últimos 30 dias"
          />
          {ranking.length === 0 ? (
            <EmptyState icon={UserCog} title="Nenhum membro na equipe">
              {canManageTeam
                ? "Cadastre seus chefes de pista, chefe de escritório e frentistas em “Minha equipe”."
                : "O gerente do posto cadastra a equipe."}
            </EmptyState>
          ) : (
            <BarList
              label="Captações por membro da equipe"
              items={ranking.map((r) => ({
                key: r.user.id,
                label: (
                  <span>
                    {r.user.full_name}
                    <span className={ui.sub}>{roleLabel(r.user.role)}</span>
                  </span>
                ),
                value: r.total,
                extra: r.won ? `${r.won} conv.` : undefined,
              }))}
            />
          )}
        </section>

        <section className={ui.card}>
          <CardHeader
            icon={Inbox}
            title="Indicações recentes"
            description="E em que pé estão no comercial"
          />
          {recent.items.length === 0 ? (
            <EmptyState icon={Inbox} title="Nenhuma captação ainda">
              Incentive a equipe a registrar as empresas que abastecem no posto.
            </EmptyState>
          ) : (
            <>
              <ul className={styles.recent}>
                {recent.items.map((l) => (
                  <li key={l.id}>
                    <Link href={`/captacoes/${l.id}`}>
                      <span className={styles.recentMain}>
                        <strong>{l.trade_name ?? l.legal_name}</strong>
                        <span className={ui.sub}>
                          {(l.referred_by ?? l.created_by).full_name} · {timeAgo(l.created_at)}
                        </span>
                      </span>
                      {l.status ? (
                        <span className={styles.statusChip}>
                          <span
                            className={styles.statusDot}
                            style={{ background: l.status.stage_color }}
                            aria-hidden
                          />
                          {l.status.stage_name}
                        </span>
                      ) : (
                        <OutcomeBadge outcome={l.outcome} />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/captacoes" className={ui.linkButton} style={{ marginTop: 8 }}>
                Ver todas as captações do posto <ArrowRight size={14} aria-hidden />
              </Link>
            </>
          )}
        </section>
      </div>

      <section className={ui.card} style={{ marginTop: 20 }}>
        <CardHeader icon={ChartColumn} title="Captações por dia" />
        <StackedColumns
          data={toColumns(a.series)}
          series={LEAD_SERIES}
          title="Captações do posto por dia"
        />
      </section>
    </>
  );
}
