import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, getCurrentUser } from "@/lib/auth";
import { STATION_SUPERVISOR_ROLES, isStationRole } from "@/lib/roles";
import type { Station } from "@/lib/types";
import { LeadForm, type LeadFormOrigin } from "./lead-form";

export const metadata: Metadata = { title: "Nova indicação" };

export default function NewLeadPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/captacoes", label: "Captações" }}
        title="Nova indicação de cliente"
        subtitle="Indique uma empresa. O sistema verifica pelo CNPJ se ela já é cadastrada."
      />
      <Suspense fallback={<p className={ui.muted}>Carregando…</p>}>
        <NewLeadContent />
      </Suspense>
    </>
  );
}

async function NewLeadContent() {
  const user = await getCurrentUser();
  const all = await authedFetch<Station[]>("/api/v1/stations");
  const stationUser = isStationRole(user.role);
  const origin: LeadFormOrigin = {
    // Perfis de posto registram pelo próprio posto; os demais escolhem a origem.
    station: stationUser ? (all.find((s) => s.id === user.station_id) ?? null) : null,
    stations: stationUser ? null : all.filter((s) => s.is_active),
    me: { id: user.id, full_name: user.full_name },
    // Supervisores podem registrar em nome de alguém da equipe (ex.: o frentista).
    team: STATION_SUPERVISOR_ROLES.includes(user.role)
      ? await authedFetch<{ id: string; full_name: string; role: string }[]>(
          "/api/v1/stations/team",
        )
      : null,
  };

  return (
    <section className={ui.card} style={{ maxWidth: 920 }}>
      <LeadForm origin={origin} />
    </section>
  );
}
