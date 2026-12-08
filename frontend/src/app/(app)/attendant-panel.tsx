import { ArrowRight, CheckCircle2, FileText, Inbox, Plus, Search, Send } from "lucide-react";
import Link from "next/link";
import { StatTile } from "@/components/charts/stat-tile";
import chart from "@/components/charts/charts.module.css";
import { CardHeader, EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, type CurrentUser } from "@/lib/auth";
import { plural } from "@/lib/format";
import { timeAgo } from "@/lib/time";
import type { LeadPage, LeadStats } from "@/lib/types";
import styles from "./dashboard.module.css";

/**
 * Painel do frentista: o mínimo para a rotina — registrar uma indicação e acompanhar as
 * próprias. Sem números da equipe nem dados de outros funcionários.
 */
export async function AttendantPanel({ user, greeting }: { user: CurrentUser; greeting: string }) {
  // A API já filtra: o frentista só recebe as captações que ele mesmo registrou.
  const [mine, stats] = await Promise.all([
    authedFetch<LeadPage>("/api/v1/leads?limit=100"),
    authedFetch<LeadStats>("/api/v1/leads/stats?days=30"),
  ]);
  const won = mine.items.filter((l) => l.status?.stage_category === "ganha").length;
  const inProgress = mine.items.filter((l) => l.status?.stage_category === "aberta").length;

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user.full_name.split(" ")[0]}`}
        subtitle="Viu uma empresa abastecendo? Indique para o comercial em menos de um minuto."
      />

      <Link href="/captacoes/nova" className={styles.cta}>
        <span className={styles.ctaIcon} aria-hidden>
          <Plus size={28} />
        </span>
        <span>
          <strong>Registrar nova captação</strong>
          <span>CNPJ, nome da empresa, contato e foto dos documentos.</span>
        </span>
        <ArrowRight size={20} aria-hidden />
      </Link>

      <div className={chart.tiles}>
        <StatTile label="Suas indicações (30 dias)" value={stats.total} />
        <StatTile
          label="Viraram clientes"
          value={won}
          hint={won ? "Ótimo trabalho!" : "Cada indicação conta."}
        />
        <StatTile label="Em andamento no comercial" value={inProgress} />
      </div>

      <div className={styles.grid}>
        <section className={ui.card}>
          <CardHeader
            icon={Inbox}
            title="Suas indicações"
            description={plural(mine.total, "registrada por você", "registradas por você")}
          />
          {mine.items.length === 0 ? (
            <EmptyState icon={Inbox} title="Você ainda não registrou captações">
              Toque em “Registrar nova captação” quando atender uma empresa.
            </EmptyState>
          ) : (
            <>
              <ul className={styles.recent}>
                {mine.items.slice(0, 8).map((l) => (
                  <li key={l.id}>
                    <Link href={`/captacoes/${l.id}`}>
                      <span className={styles.recentMain}>
                        <strong>{l.trade_name ?? l.legal_name}</strong>
                        <span className={ui.sub}>{timeAgo(l.created_at)}</span>
                      </span>
                      {l.status && (
                        <span className={styles.statusChip}>
                          <span
                            className={styles.statusDot}
                            style={{ background: l.status.stage_color }}
                            aria-hidden
                          />
                          {l.status.stage_name}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              {mine.total > 8 && (
                <Link href="/captacoes" className={ui.linkButton} style={{ marginTop: 8 }}>
                  Ver todas <ArrowRight size={14} aria-hidden />
                </Link>
              )}
            </>
          )}
        </section>

        <section className={ui.card}>
          <CardHeader icon={CheckCircle2} title="Como funciona" />
          <ol className={styles.steps}>
            <li>
              <span aria-hidden>
                <Search size={16} />
              </span>
              <div>
                <strong>Digite o CNPJ</strong>
                <p>O sistema avisa na hora se a empresa já é cadastrada.</p>
              </div>
            </li>
            <li>
              <span aria-hidden>
                <FileText size={16} />
              </span>
              <div>
                <strong>Complete e anexe</strong>
                <p>Nome, contato e fotos do cartão CNPJ ou contrato, se tiver.</p>
              </div>
            </li>
            <li>
              <span aria-hidden>
                <Send size={16} />
              </span>
              <div>
                <strong>Acompanhe</strong>
                <p>Veja aqui em que etapa o comercial está com cada indicação.</p>
              </div>
            </li>
          </ol>
        </section>
      </div>
    </>
  );
}
