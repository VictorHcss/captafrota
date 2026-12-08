import type { Metadata } from "next";
import { Suspense } from "react";
import { createCompany } from "@/app/actions/companies";
import { PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { requireRole } from "@/lib/auth";
import { COMMERCIAL_ROLES } from "@/lib/roles";
import { CompanyForm } from "../company-form";

export const metadata: Metadata = { title: "Nova empresa" };

export default function NewCompanyPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/empresas", label: "Empresas" }}
        title="Nova empresa"
        subtitle="Aceita CNPJ numérico e o novo formato alfanumérico da Receita."
      />
      <Suspense fallback={<p className={ui.muted}>Carregando…</p>}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireRole(COMMERCIAL_ROLES);
  return (
    <section className={ui.card}>
      <CompanyForm action={createCompany} submitLabel="Cadastrar empresa" />
    </section>
  );
}
