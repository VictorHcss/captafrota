import { CircleCheck, FileText, FolderOpen, Inbox, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deleteCompany } from "@/app/actions/company-documents";
import { saveCommercialForm, updateCompany } from "@/app/actions/companies";
import { ConfirmButton } from "@/components/confirm-button";
import { CardHeader, EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { ApiError } from "@/lib/api";
import { authedFetch, requireRole } from "@/lib/auth";
import { COMMERCIAL_FORM_FIELDS } from "@/lib/commercial-form";
import { COMMERCIAL_ROLES, COMPANY_MANAGER_ROLES } from "@/lib/roles";
import type { Company, CompanyDocuments, LeadPage } from "@/lib/types";
import { OutcomeBadge } from "../../captacoes/outcome-badge";
import { CompanyForm } from "../company-form";
import { CommercialFormCard } from "./commercial-form-card";
import styles from "./company.module.css";
import { DocumentsPanel } from "./documents-panel";

export const metadata: Metadata = { title: "Empresa" };

export default function CompanyPage({ params, searchParams }: PageProps<"/empresas/[id]">) {
  return (
    <Suspense fallback={<p className={ui.muted}>Carregando empresa…</p>}>
      <CompanyContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CompanyContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole(COMMERCIAL_ROLES);
  const canManage = COMPANY_MANAGER_ROLES.includes(user.role);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const showArchived = Boolean(sp.arquivados) && canManage;

  let company: Company;
  let documents: CompanyDocuments;
  try {
    company = await authedFetch<Company>(`/api/v1/companies/${encodeURIComponent(id)}`);
    documents = await authedFetch<CompanyDocuments>(
      `/api/v1/companies/${encodeURIComponent(id)}/documents${showArchived ? "?include_archived=true" : ""}`,
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 422)) notFound();
    throw err;
  }

  const dt = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

  return (
    <>
      <PageHeader
        back={{ href: "/empresas", label: "Empresas" }}
        title={company.trade_name ?? company.legal_name}
        subtitle={
          <span className={ui.primaryCell}>
            <span className={ui.mono}>{company.cnpj_formatted}</span>
            {company.registration_status && (
              <span className={ui.chip}>{company.registration_status}</span>
            )}
          </span>
        }
      />

      {sp.criada && (
        <div className={ui.banner} role="status">
          <CircleCheck size={18} aria-hidden /> Empresa cadastrada com sucesso.
        </div>
      )}

      <div className={ui.twoCol}>
        <section className={ui.card}>
          <CardHeader icon={FileText} title="Dados cadastrais" />
          <CompanyForm
            action={updateCompany.bind(null, company.id)}
            company={company}
            submitLabel="Salvar alterações"
          />
        </section>

        <div>
          <section className={ui.card}>
            <dl className={ui.dl}>
              <div>
                <dt>Primeiro registro</dt>
                <dd>{dt(company.created_at)}</dd>
              </div>
              <div>
                <dt>Última alteração</dt>
                <dd>{dt(company.updated_at)}</dd>
              </div>
            </dl>
          </section>
          <LeadHistory companyId={company.id} />
          {canManage && (
            <section className={`${ui.card} ${styles.danger}`}>
              <CardHeader
                icon={Trash2}
                title="Excluir empresa"
                description="Só é possível quando não há captações, para preservar o histórico."
              />
              <ConfirmButton
                className={ui.buttonSecondary}
                label="Excluir esta empresa"
                title={`Excluir ${company.trade_name ?? company.legal_name}?`}
                description="O cadastro e todos os documentos da empresa serão apagados definitivamente. Esta ação não pode ser desfeita."
                confirmLabel="Excluir definitivamente"
                action={deleteCompany.bind(null, company.id)}
              />
            </section>
          )}
        </div>
      </div>

      <CommercialFormCard
        fields={COMMERCIAL_FORM_FIELDS}
        saved={company.commercial_form}
        updatedAt={company.commercial_form_updated_at}
        action={saveCommercialForm.bind(null, company.id)}
      />

      <section className={ui.card} id="documentos">
        <CardHeader
          icon={FolderOpen}
          title="Documentos da empresa"
          description="Organizados por categoria, com histórico de versões. Só a área comercial acessa."
        />
        <DocumentsPanel
          companyId={company.id}
          data={documents}
          canManage={canManage}
          showArchived={showArchived}
        />
      </section>
    </>
  );
}

async function LeadHistory({ companyId }: { companyId: string }) {
  const data = await authedFetch<LeadPage>(
    `/api/v1/leads?company_id=${encodeURIComponent(companyId)}&limit=20`,
  );
  return (
    <section className={ui.card}>
      <CardHeader
        icon={Inbox}
        title="Captações"
        description={
          data.total
            ? `${data.total} ${data.total === 1 ? "indicação" : "indicações"} desta empresa`
            : undefined
        }
      />
      {data.items.length === 0 ? (
        <EmptyState icon={Inbox} title="Sem captações">
          Esta empresa foi cadastrada diretamente pelo comercial.
        </EmptyState>
      ) : (
        <ul className={styles.timeline}>
          {data.items.map((l) => (
            <li key={l.id}>
              <Link href={`/captacoes/${l.id}`}>
                <strong>
                  {l.station.code} · {(l.referred_by ?? l.created_by).full_name}
                </strong>
                <span className={ui.sub}>
                  {new Date(l.created_at).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              </Link>
              <OutcomeBadge outcome={l.outcome} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
