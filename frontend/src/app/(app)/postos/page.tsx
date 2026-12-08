import { Fuel, MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { setStationActive } from "@/app/actions/stations";
import { CardHeader, EmptyState, PageHeader, StatusBadge } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, requireRole } from "@/lib/auth";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import type { Station } from "@/lib/types";
import { StationForm } from "./station-form";

export const metadata: Metadata = { title: "Postos" };

export default function StationsPage() {
  return (
    <>
      <PageHeader title="Postos" subtitle="Unidades da rede que originam as captações." />
      <Suspense fallback={<p className={ui.muted}>Carregando postos…</p>}>
        <StationsContent />
      </Suspense>
    </>
  );
}

async function StationsContent() {
  await requireRole(MANAGEMENT_ROLES);
  const stations = await authedFetch<Station[]>("/api/v1/stations");
  const active = stations.filter((s) => s.is_active).length;

  return (
    <div className={ui.twoCol}>
      <div>
        <div className={ui.tableWrap}>
          {stations.length === 0 ? (
            <EmptyState icon={Fuel} title="Nenhum posto cadastrado">
              Cadastre o primeiro posto ao lado para começar a vincular a equipe.
            </EmptyState>
          ) : (
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>Posto</th>
                  <th>Localização</th>
                  <th>Situação</th>
                  <th className={ui.cellRight}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className={ui.primaryCell}>
                        <span className={ui.chip}>
                          <span className={ui.mono}>{s.code}</span>
                        </span>
                        <strong>{s.name}</strong>
                      </div>
                    </td>
                    <td>
                      {s.city || s.state ? (
                        <span className={ui.primaryCell}>
                          <MapPin size={14} className={ui.muted} aria-hidden />
                          {[s.city, s.state].filter(Boolean).join(" / ")}
                        </span>
                      ) : (
                        <span className={ui.muted}>—</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge active={s.is_active} />
                    </td>
                    <td className={ui.cellRight}>
                      <form action={setStationActive.bind(null, s.id, !s.is_active)}>
                        <button
                          type="submit"
                          className={s.is_active ? ui.linkDanger : ui.linkButton}
                        >
                          {s.is_active ? "Desativar" : "Reativar"}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {stations.length > 0 && (
          <p className={`${ui.muted} ${ui.pagination}`}>
            {stations.length} {stations.length === 1 ? "posto" : "postos"} · {active}{" "}
            {active === 1 ? "ativo" : "ativos"}
          </p>
        )}
      </div>

      <section className={ui.card}>
        <CardHeader icon={Plus} title="Novo posto" description="O código não pode ser alterado depois." />
        <StationForm />
      </section>
    </div>
  );
}
