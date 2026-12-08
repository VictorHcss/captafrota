import { ArrowRight, Building2, Fuel, History, Inbox, Plus, Users } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardHeader, EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, getCurrentUser, type CurrentUser } from "@/lib/auth";
import {
  ANALYTICS_ROLES,
  COMMERCIAL_ROLES,
  MANAGEMENT_ROLES,
  STATION_SUPERVISOR_ROLES,
  isStationRole,
} from "@/lib/roles";
import type { CompanyPage, LeadPage, LeadStats, Station, User } from "@/lib/types";
import { OutcomeBadge } from "./captacoes/outcome-badge";
import styles from "./dashboard.module.css";
import { AttendantPanel } from "./attendant-panel";
import { StationManagerPanel } from "./station-panel";

export default function Home() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(new Date()),
  );
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

async function Dashboard() {
  const user = await getCurrentUser();
  // O painel usa o horário atual (saudação, "há 2 horas"): renderiza sempre na hora do
  // pedido, nunca num prefetch/prerender (o Next 16 acusa `new Date()` nesses casos).
  await connection();
  // Cada perfil do posto tem o seu painel; comercial e admin seguem abaixo.
  if (STATION_SUPERVISOR_ROLES.includes(user.role)) {
    return <StationManagerPanel user={user} greeting={greeting()} />;
  }
  if (user.role === "frentista") {
    return <AttendantPanel user={user} greeting={greeting()} />;
  }
  const firstName = user.full_name.split(" ")[0];
  const isCommercial = COMMERCIAL_ROLES.includes(user.role);
  const atStation = isStationRole(user.role);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={
          atStation
            ? "Indicou uma empresa? Registre a captação em menos de um minuto."
            : "Este é o resumo da operação comercial da rede."
        }
        actions={
          <Link href="/captacoes/nova" className={ui.button}>
            <Plus size={17} aria-hidden /> Nova captação
          </Link>
        }
      />

      {atStation && (
        <Link href="/captacoes/nova" className={styles.cta}>
          <span className={styles.ctaIcon} aria-hidden>
            <Inbox size={26} />
          </span>
          <span>
            <strong>Registrar captação</strong>
            <span>Informe o CNPJ, os dados da empresa e anexe os documentos.</span>
          </span>
          <ArrowRight size={20} aria-hidden />
        </Link>
      )}

      <Stats user={user} />

      <div className={styles.grid}>
        <RecentLeads />
        {isCommercial && (
          <section className={ui.card}>
            <CardHeader icon={Building2} title="Atalhos" />
            <div className={styles.shortcuts}>
              <Shortcut href="/comercial" label="Abrir a caixa de entrada" />
              {ANALYTICS_ROLES.includes(user.role) && (
                <Shortcut href="/indicadores" label="Ver indicadores" />
              )}
              <Shortcut href="/empresas" label="Consultar empresas" />
              <Shortcut href="/empresas/nova" label="Cadastrar empresa" />
              {MANAGEMENT_ROLES.includes(user.role) && (
                <>
                  <Shortcut href="/usuarios" label="Gerenciar usuários" />
                  <Shortcut href="/postos" label="Gerenciar postos" />
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function Shortcut({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.shortcut}>
      {label}
      <ArrowRight size={16} aria-hidden />
    </Link>
  );
}

async function Stats({ user }: { user: CurrentUser }) {
  const isAdmin = MANAGEMENT_ROLES.includes(user.role);
  const isCommercial = COMMERCIAL_ROLES.includes(user.role);
  const [leads, companies, stations, users] = await Promise.all([
    authedFetch<LeadStats>("/api/v1/leads/stats?days=30"),
    isCommercial ? authedFetch<CompanyPage>("/api/v1/companies?limit=1") : null,
    isAdmin ? authedFetch<Station[]>("/api/v1/stations") : null,
    isAdmin ? authedFetch<User[]>("/api/v1/users") : null,
  ]);

  return (
    <div className={ui.stats}>
      <Link href="/captacoes" className={ui.stat}>
        <span>
          <span className={ui.statLabel}>Captações (30 dias)</span>
          <span className={ui.statValue}>{leads.total}</span>
          <span className={ui.statHint}>
            {leads.new_company} {leads.new_company === 1 ? "nova" : "novas"} ·{" "}
            {leads.existing_company} já {leads.existing_company === 1 ? "cadastrada" : "cadastradas"}
          </span>
        </span>
        <span className={ui.statIconBrand} aria-hidden>
          <Inbox size={18} />
        </span>
      </Link>
      {isCommercial && (
        <Link href="/captacoes?tipo=nova_empresa" className={ui.stat}>
          <span>
            <span className={ui.statLabel}>Empresas novas (30 dias)</span>
            <span className={ui.statValue}>{leads.new_company}</span>
            <span className={ui.statHint}>Encaminhadas ao comercial</span>
          </span>
          <span className={ui.statIcon} aria-hidden>
            <Building2 size={18} />
          </span>
        </Link>
      )}
      {companies && (
        <Link href="/empresas" className={ui.stat}>
          <span>
            <span className={ui.statLabel}>Empresas cadastradas</span>
            <span className={ui.statValue}>{companies.total}</span>
            <span className={ui.statHint}>Base central, única por CNPJ</span>
          </span>
          <span className={ui.statIcon} aria-hidden>
            <History size={18} />
          </span>
        </Link>
      )}
      {stations && (
        <Link href="/postos" className={ui.stat}>
          <span>
            <span className={ui.statLabel}>Postos ativos</span>
            <span className={ui.statValue}>{stations.filter((s) => s.is_active).length}</span>
            <span className={ui.statHint}>{stations.length} no total</span>
          </span>
          <span className={ui.statIcon} aria-hidden>
            <Fuel size={18} />
          </span>
        </Link>
      )}
      {users && (
        <Link href="/usuarios" className={ui.stat}>
          <span>
            <span className={ui.statLabel}>Usuários ativos</span>
            <span className={ui.statValue}>{users.filter((u) => u.is_active).length}</span>
            <span className={ui.statHint}>{users.length} no total</span>
          </span>
          <span className={ui.statIcon} aria-hidden>
            <Users size={18} />
          </span>
        </Link>
      )}
    </div>
  );
}

async function RecentLeads() {
  const data = await authedFetch<LeadPage>("/api/v1/leads?limit=5");
  return (
    <section className={ui.card}>
      <CardHeader icon={Inbox} title="Captações recentes" />
      {data.items.length === 0 ? (
        <EmptyState icon={Inbox} title="Nenhuma captação ainda">
          As indicações registradas nos postos aparecem aqui.
        </EmptyState>
      ) : (
        <>
          <ul className={styles.recent}>
            {data.items.map((l) => (
              <li key={l.id}>
                <Link href={`/captacoes/${l.id}`}>
                  <span className={styles.recentMain}>
                    <strong>{l.trade_name ?? l.legal_name}</strong>
                    <span className={ui.sub}>
                      {l.station.code} · {(l.referred_by ?? l.created_by).full_name} ·{" "}
                      {new Date(l.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </span>
                  <OutcomeBadge outcome={l.outcome} />
                </Link>
              </li>
            ))}
          </ul>
          {data.total > data.items.length && (
            <Link href="/captacoes" className={ui.linkButton} style={{ marginTop: 8 }}>
              Ver todas ({data.total}) <ArrowRight size={14} aria-hidden />
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Carregando painel">
      <span style={{ width: 280, maxWidth: "100%", height: 30 }} />
      <span style={{ width: 360, maxWidth: "100%", height: 16 }} />
      <div className={ui.stats} style={{ marginTop: 24 }}>
        <span style={{ height: 104 }} />
        <span style={{ height: 104 }} />
        <span style={{ height: 104 }} />
      </div>
    </div>
  );
}
