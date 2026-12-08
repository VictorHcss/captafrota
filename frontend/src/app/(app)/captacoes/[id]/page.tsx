import {
  Building2,
  CircleAlert,
  Download,
  FileText,
  History,
  ImageIcon,
  Paperclip,
  SquareKanban,
  User,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardHeader, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { ApiError } from "@/lib/api";
import { authedFetch, getCurrentUser } from "@/lib/auth";
import {
  DOC_CATEGORY_LABEL,
  INTEREST_LABEL,
  OUTCOME_DESCRIPTION,
  QUALIFICATION_LABEL,
  describeMissing,
  formatBytes,
} from "@/lib/leads";
import { COMMERCIAL_ROLES } from "@/lib/roles";
import type { LeadDetail } from "@/lib/types";
import styles from "../leads.module.css";
import { OutcomeBadge } from "../outcome-badge";
import { UploadMore } from "./upload-more";

export const metadata: Metadata = { title: "Captação" };

export default function LeadPage({ params, searchParams }: PageProps<"/captacoes/[id]">) {
  return (
    <Suspense fallback={<p className={ui.muted}>Carregando captação…</p>}>
      <LeadContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LeadContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp, user] = await Promise.all([params, searchParams, getCurrentUser()]);

  let lead: LeadDetail;
  try {
    lead = await authedFetch<LeadDetail>(`/api/v1/leads/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 422)) notFound();
    throw err;
  }

  const isCommercial = COMMERCIAL_ROLES.includes(user.role);
  const justCreated = Boolean(sp.registrada);
  const failed = Number(sp.falhas) || 0;
  const isNew = lead.outcome === "nova_empresa";
  const missing = describeMissing(lead.missing_documents);
  const dt = new Date(lead.created_at).toLocaleString("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
  });

  return (
    <>
      <PageHeader
        back={{ href: "/captacoes", label: "Captações" }}
        title={lead.trade_name ?? lead.legal_name}
        subtitle={
          <span className={ui.primaryCell}>
            <span className={ui.mono}>{lead.cnpj_formatted}</span>
            <OutcomeBadge outcome={lead.outcome} />
            {lead.qualification && (
              <span className={lead.qualification === "qualificada" ? ui.badge : ui.badgeOff}>
                {QUALIFICATION_LABEL[lead.qualification]}
              </span>
            )}
          </span>
        }
        actions={
          justCreated && (
            <Link href="/captacoes/nova" className={ui.button}>
              Registrar outra
            </Link>
          )
        }
      />

      {justCreated && (
        <div className={isNew ? styles.resultNew : styles.resultExisting} role="status">
          {isNew ? <Building2 size={22} aria-hidden /> : <History size={22} aria-hidden />}
          <div>
            <h2>{isNew ? "Captação enviada ao comercial" : "Captação registrada"}</h2>
            <p>{OUTCOME_DESCRIPTION[lead.outcome]}</p>
          </div>
        </div>
      )}
      {failed > 0 && (
        <div className={ui.bannerWarn} role="alert">
          <CircleAlert size={18} aria-hidden />
          {failed === 1
            ? "1 documento não pôde ser enviado. Tente anexar de novo abaixo."
            : `${failed} documentos não puderam ser enviados. Tente anexar de novo abaixo.`}
        </div>
      )}

      <div className={ui.twoCol}>
        <div>
          <section className={ui.card}>
            <CardHeader
              icon={Building2}
              title="Dados informados"
              description="Como foram registrados no momento da captação."
            />
            <dl className={ui.dl}>
              <Item label="Razão social" value={lead.legal_name} />
              <Item label="Nome fantasia" value={lead.trade_name} />
              <Item label="Responsável pela frota" value={lead.contact_name} />
              <Item label="Telefone principal" value={lead.phone} />
              <Item label="Telefone secundário" value={lead.secondary_phone} />
              {lead.email && <Item label="E-mail" value={lead.email} />}
            </dl>
            <p className={ui.formSection} style={{ marginTop: 20 }}>
              Qualificação comercial
            </p>
            <dl className={ui.dl} style={{ marginTop: 10 }}>
              <Item
                label="Tipo de indicação"
                value={lead.qualification && QUALIFICATION_LABEL[lead.qualification]}
              />
              <Item
                label="Passa frequentemente pela rodovia?"
                value={
                  lead.frequent_highway === null ? null : lead.frequent_highway ? "Sim" : "Não"
                }
              />
              <Item
                label="Grau de interesse"
                value={lead.interest_level && INTEREST_LABEL[lead.interest_level]}
              />
            </dl>
            {lead.notes && (
              <>
                <p className={ui.formSection} style={{ marginTop: 20 }}>
                  Observações sobre o cliente
                </p>
                <p style={{ whiteSpace: "pre-wrap", margin: "10px 0 0" }}>{lead.notes}</p>
              </>
            )}
          </section>

          <section className={ui.card}>
            <CardHeader
              icon={Paperclip}
              title="Documentos"
              description={
                lead.documents.length
                  ? `${lead.documents.length} ${lead.documents.length === 1 ? "arquivo" : "arquivos"}`
                  : "Nenhum documento anexado."
              }
            />
            {missing && (
              <div className={ui.bannerWarn} role="note" style={{ marginBottom: 14 }}>
                <CircleAlert size={18} aria-hidden />
                <span>
                  <strong>Documentação pendente:</strong> falta {missing}.
                </span>
              </div>
            )}
            {lead.documents.length > 0 && (
              <ul className={styles.docs}>
                {lead.documents.map((d) => (
                  <li key={d.id}>
                    <a href={`/captacoes/${lead.id}/documentos/${d.id}`} download>
                      {d.content_type.startsWith("image/") ? (
                        <ImageIcon size={18} aria-hidden />
                      ) : (
                        <FileText size={18} aria-hidden />
                      )}
                      <span className={styles.docName}>
                        {d.category !== "outro" && (
                          <strong>{DOC_CATEGORY_LABEL[d.category]} · </strong>
                        )}
                        {d.original_name}
                      </span>
                      <span className={ui.hint}>{formatBytes(d.size_bytes)}</span>
                      <Download size={16} aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <UploadMore
              key={Object.keys(lead.missing_documents).join()}
              leadId={lead.id}
              suggested={
                lead.missing_documents.contrato_social
                  ? "contrato_social"
                  : lead.missing_documents.crlv
                    ? "crlv"
                    : "outro"
              }
            />
          </section>
        </div>

        <aside>
          <section className={ui.card}>
            <dl className={ui.dl} style={{ gridTemplateColumns: "1fr" }}>
              <Item label="Registrada em" value={dt} />
              <Item label="Posto de origem" value={`${lead.station.code} — ${lead.station.name}`} />
              <div>
                <dt>Funcionário responsável</dt>
                <dd className={ui.primaryCell}>
                  <User size={14} className={ui.muted} aria-hidden />{" "}
                  {(lead.referred_by ?? lead.created_by).full_name}
                </dd>
              </div>
              {lead.referred_by && lead.referred_by.id !== lead.created_by.id && (
                <Item label="Registrada por" value={lead.created_by.full_name} />
              )}
            </dl>
          </section>
          {lead.status && (
            <section className={ui.card}>
              <CardHeader icon={SquareKanban} title="Situação no comercial" />
              <p className={ui.primaryCell} style={{ margin: 0, fontWeight: 600 }}>
                <span
                  aria-hidden
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: lead.status.stage_color,
                  }}
                />
                {lead.status.stage_name}
              </p>
              <p className={ui.muted} style={{ margin: "6px 0 0", fontSize: "0.88rem" }}>
                {lead.status.assignee_name
                  ? `Responsável: ${lead.status.assignee_name}`
                  : "Aguardando um vendedor assumir."}
              </p>
              {isCommercial && (
                <Link
                  href={`/comercial?card=${encodeURIComponent(lead.status.deal_id)}`}
                  className={ui.linkButton}
                  style={{ marginTop: 8 }}
                >
                  Abrir na caixa de entrada
                </Link>
              )}
            </section>
          )}
          <section className={ui.card}>
            <CardHeader icon={Building2} title="Empresa no cadastro" />
            <p style={{ margin: "0 0 4px", fontWeight: 600 }}>
              {lead.company.trade_name ?? lead.company.legal_name}
            </p>
            <p className={`${ui.mono} ${ui.muted}`} style={{ margin: 0 }}>
              {lead.company.cnpj_formatted}
            </p>
            {isCommercial && (
              <Link
                href={`/empresas/${lead.company.id}`}
                className={ui.buttonSecondary}
                style={{ marginTop: 16, width: "100%" }}
              >
                Abrir ficha da empresa
              </Link>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || <span className={ui.muted}>—</span>}</dd>
    </div>
  );
}
