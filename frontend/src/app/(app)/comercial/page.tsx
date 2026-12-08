import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, requireRole } from "@/lib/auth";
import { COMMERCIAL_ROLES, MANAGEMENT_ROLES } from "@/lib/roles";
import type { Assignable, Board, Station } from "@/lib/types";
import { KanbanBoard } from "./kanban-board";
import styles from "./kanban.module.css";

export const metadata: Metadata = { title: "Caixa de entrada" };

const VIEWS = [
  { value: "", label: "Todos" },
  { value: "me", label: "Meus cards" },
  { value: "none", label: "Sem responsável" },
];

export default function InboxPage({ searchParams }: PageProps<"/comercial">) {
  return (
    <div data-fullwidth>
      <Suspense fallback={<p className={ui.muted}>Carregando caixa de entrada…</p>}>
        <InboxContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function InboxContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole(COMMERCIAL_ROLES);
  const sp = await searchParams;
  const view = first(sp.ver);
  const stationId = first(sp.posto);
  const q = first(sp.q).trim();
  const openCard = first(sp.card) || null;

  const params = new URLSearchParams();
  if (view === "me" || view === "none") params.set("assignee", view);
  if (stationId) params.set("station_id", stationId);
  if (q) params.set("q", q);

  const [board, stations, assignable] = await Promise.all([
    authedFetch<Board>(`/api/v1/board?${params}`),
    authedFetch<Station[]>("/api/v1/stations"),
    authedFetch<Assignable[]>("/api/v1/deals/assignable-users"),
  ]);

  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ver: view, posto: stationId, q, ...changes })) {
      if (v) next.set(k, v);
    }
    const s = next.toString();
    return s ? `/comercial?${s}` : "/comercial";
  };
  const openCount = board.columns
    .filter((c) => c.stage.category === "aberta")
    .reduce((s, c) => s + c.total, 0);

  return (
    <>
      <PageHeader
        title="Caixa de entrada"
        subtitle={`${openCount} ${openCount === 1 ? "card em andamento" : "cards em andamento"} · arraste os cards entre as etapas ou clique para ver os detalhes.`}
        actions={
          MANAGEMENT_ROLES.includes(user.role) && (
            <Link href="/configuracoes/funil" className={ui.buttonSecondary}>
              Configurar etapas
            </Link>
          )
        }
      />

      <div className={styles.toolbar}>
        <nav className={styles.segmented} aria-label="Responsável">
          {VIEWS.map((v) => (
            <Link
              key={v.value}
              href={href({ ver: v.value })}
              className={view === v.value ? styles.segActive : styles.seg}
              aria-current={view === v.value ? "page" : undefined}
            >
              {v.label}
            </Link>
          ))}
        </nav>
        <form className={ui.search} role="search">
          {view && <input type="hidden" name="ver" value={view} />}
          <Search size={17} className={ui.searchIcon} aria-hidden />
          <input
            name="q"
            className={ui.searchInput}
            defaultValue={q}
            placeholder="Empresa ou CNPJ"
            aria-label="Buscar cards"
          />
          <select
            name="posto"
            className={ui.input}
            defaultValue={stationId}
            aria-label="Posto"
            style={{ width: 160 }}
          >
            <option value="">Todos os postos</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <button type="submit" className={ui.buttonSecondary}>
            Filtrar
          </button>
        </form>
      </div>

      <KanbanBoard
        board={board}
        assignable={assignable}
        currentUser={{ id: user.id, role: user.role }}
        initialCardId={openCard}
      />
    </>
  );
}
