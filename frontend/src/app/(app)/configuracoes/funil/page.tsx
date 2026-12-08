import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, requireRole } from "@/lib/auth";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import type { Pipeline } from "@/lib/types";
import { StageEditor } from "./stage-editor";

export const metadata: Metadata = { title: "Etapas do funil" };

export default function FunnelSettingsPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/comercial", label: "Caixa de entrada" }}
        title="Etapas do funil"
        subtitle="Defina as baias da caixa de entrada comercial: nome, cor, ordem e o que cada uma significa."
      />
      <Suspense fallback={<p className={ui.muted}>Carregando…</p>}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireRole(MANAGEMENT_ROLES);
  const [pipeline] = await authedFetch<Pipeline[]>("/api/v1/pipelines");
  return <StageEditor pipeline={pipeline} />;
}
