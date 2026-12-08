import { ChevronLeft, ChevronRight, Inbox, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, getCurrentUser } from "@/lib/auth";
import { COMMERCIAL_ROLES, STATION_SUPERVISOR_ROLES, type Role } from "@/lib/roles";
import type { LeadOutcome, LeadPage, Station } from "@/lib/types";
import { OutcomeBadge } from "./outcome-badge";
import styles from "./leads.module.css";

export const metadata: Metadata = { title: "Captações" };

const PAGE_SIZE = 25;

const TABS: { value: LeadOutcome | ""; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "nova_empresa", label: "Novas empresas" },
  { value: "empresa_existente", label: "Já cadastradas" },
];

function subtitleFor(role: Role): string {
  if (COMMERCIAL_ROLES.includes(role)) return "Todas as captações registradas pelos postos.";
  if (STATION_SUPERVISOR_ROLES.includes(role)) {
    return "Captações registradas pela equipe do seu posto.";
  }
  return "Empresas que você indicou.";
}

export default function LeadsPage({ searchParams }: PageProps<"/captacoes">) {
  return (
    <Suspense fallback={<p className={ui.muted}>Carregando captações…</p>}>
      <LeadsContent searchParams={searchParams} />
    </Suspense>
  );
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function LeadsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const q = first(sp.q).trim();
  const outcome = first(sp.tipo) as LeadOutcome | "";
  const stationId = first(sp.posto);
  const page = Math.max(1, Number.parseInt(first(sp.pagina), 10) || 1);
  const isCommercial = COMMERCIAL_ROLES.includes(user.role);

  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
  });
  if (q) params.set("q", q);
  if (outcome === "nova_empresa" || outcome === "empresa_existente") params.set("outcome", outcome);
  if (stationId) params.set("station_id", stationId);

  const [data, stations] = await Promise.all([
    authedFetch<LeadPage>(`/api/v1/leads?${params}`),
    isCommercial ? authedFetch<Station[]>("/api/v1/stations") : Promise.resolve(null),
  ]);
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams();
    const merged = { q, tipo: outcome, posto: stationId, ...changes };
    for (const [k, val] of Object.entries(merged)) if (val) next.set(k, val);
    const s = next.toString();
    return s ? `/captacoes?${s}` : "/captacoes";
  };
  const filtered = Boolean(q || outcome || stationId);

  return (
    <>
      <PageHeader
        title="Captações"
        subtitle={subtitleFor(user.role)}
        actions={
          <Link href="/captacoes/nova" className={ui.button}>
            <Plus size={17} aria-hidden /> Nova captação
          </Link>
        }
      />

      <nav className={styles.tabs} aria-label="Filtrar por resultado">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={href({ tipo: t.value, pagina: "" })}
            className={outcome === t.value ? styles.tabActive : styles.tab}
            aria-current={outcome === t.value ? "page" : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className={ui.toolbar}>
        <form className={ui.search} role="search">
          <Search size={17} className={ui.searchIcon} aria-hidden />
          <input
            name="q"
            className={ui.searchInput}
            defaultValue={q}
            placeholder="Empresa ou CNPJ"
            aria-label="Buscar captações"
          />
          {outcome && <input type="hidden" name="tipo" value={outcome} />}
          {stations && (
            <select
              name="posto"
              className={ui.input}
              defaultValue={stationId}
              aria-label="Posto"
              style={{ width: 170 }}
            >
              <option value="">Todos os postos</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className={ui.buttonSecondary}>
            Filtrar
          </button>
        </form>
        {filtered && (
          <Link href="/captacoes" className={ui.linkButton}>
            Limpar filtros
          </Link>
        )}
      </div>

      <div className={ui.tableWrap}>
        {data.items.length === 0 ? (
          filtered ? (
            <EmptyState icon={Search} title="Nada encontrado">
              Nenhuma captação corresponde aos filtros.
            </EmptyState>
          ) : (
            <EmptyState icon={Inbox} title="Nenhuma captação ainda">
              Quando uma empresa for indicada em um posto, ela aparece aqui.
            </EmptyState>
          )
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>Resultado</th>
                <th>Situação no comercial</th>
                <th>Posto</th>
                <th>Indicada por</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/captacoes/${l.id}`}>{l.trade_name ?? l.legal_name}</Link>
                    <span className={`${ui.sub} ${ui.mono}`}>{l.cnpj_formatted}</span>
                  </td>
                  <td>
                    <OutcomeBadge outcome={l.outcome} />
                  </td>
                  <td>
                    {l.status ? (
                      <span className={ui.primaryCell}>
                        <span
                          aria-hidden
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: l.status.stage_color,
                          }}
                        />
                        {l.status.stage_name}
                      </span>
                    ) : (
                      <span className={ui.muted}>—</span>
                    )}
                  </td>
                  <td>
                    <span className={ui.chip}>{l.station.code}</span>
                  </td>
                  <td>{(l.referred_by ?? l.created_by).full_name}</td>
                  <td className={ui.muted}>
                    {new Date(l.created_at).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data.total > 0 && (
        <div className={ui.pagination}>
          <span className={ui.muted}>
            {data.total} {data.total === 1 ? "captação" : "captações"}
            {pages > 1 && ` · página ${page} de ${pages}`}
          </span>
          {pages > 1 && (
            <span className={ui.headerActions}>
              {page > 1 && (
                <Link href={href({ pagina: String(page - 1) })} className={ui.buttonSecondary}>
                  <ChevronLeft size={16} aria-hidden /> Anterior
                </Link>
              )}
              {page < pages && (
                <Link href={href({ pagina: String(page + 1) })} className={ui.buttonSecondary}>
                  Próxima <ChevronRight size={16} aria-hidden />
                </Link>
              )}
            </span>
          )}
        </div>
      )}
    </>
  );
}
