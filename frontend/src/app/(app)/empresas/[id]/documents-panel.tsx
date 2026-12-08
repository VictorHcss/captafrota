"use client";

import {
  Archive,
  ArchiveRestore,
  Download,
  FileText,
  History,
  ImageIcon,
  Inbox,
  Upload,
} from "lucide-react";
import { useActionState, useState } from "react";
import {
  replaceCompanyDocument,
  setCompanyDocumentArchived,
  uploadCompanyDocument,
} from "@/app/actions/company-documents";
import { ConfirmButton } from "@/components/confirm-button";
import { FormStatus } from "@/components/form-status";
import { EmptyState } from "@/components/page";
import ui from "@/components/ui.module.css";
import { ACCEPT_ATTR, MAX_FILE_MB, formatBytes } from "@/lib/leads";
import { formatDateTime } from "@/lib/time";
import type { CompanyDocument, CompanyDocuments, DocumentCategory, FormState } from "@/lib/types";
import styles from "./documents.module.css";

type Versioned = FormState & { version?: number };

/** Envolve uma action para contar envios: remonta o formulário (limpa o arquivo) a cada um. */
function versioned<A extends unknown[]>(
  action: (...args: [...A, FormState, FormData]) => Promise<FormState>,
  ...bound: A
) {
  return async (prev: Versioned, fd: FormData): Promise<Versioned> => ({
    ...(await action(...bound, prev, fd)),
    version: (prev.version ?? 0) + 1,
  });
}

export function DocumentsPanel({
  companyId,
  data,
  canManage,
  showArchived,
}: {
  companyId: string;
  data: CompanyDocuments;
  canManage: boolean;
  showArchived: boolean;
}) {
  const categories = Object.entries(data.categories) as [DocumentCategory, string][];
  const grouped = categories
    .map(([key, label]) => ({
      key,
      label,
      docs: data.documents.filter((d) => d.category === key),
    }))
    .filter((g) => g.docs.length > 0);

  return (
    <div className={styles.panel}>
      <UploadForm companyId={companyId} categories={categories} />

      {grouped.length === 0 ? (
        <EmptyState icon={FileText} title="Nenhum documento da empresa">
          Envie o cartão CNPJ, o contrato social e os demais documentos do cadastro.
        </EmptyState>
      ) : (
        grouped.map((g) => (
          <section key={g.key} className={styles.group}>
            <h3>{g.label}</h3>
            <ul className={styles.list}>
              {g.docs.map((doc) => (
                <DocumentRow
                  key={`${doc.id}-${doc.versions.length}-${doc.archived_at}`}
                  companyId={companyId}
                  doc={doc}
                  canManage={canManage}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {canManage && (
        <a
          className={ui.linkButton}
          href={showArchived ? `/empresas/${companyId}` : `/empresas/${companyId}?arquivados=1`}
        >
          {showArchived ? "Ocultar arquivados" : "Mostrar documentos arquivados"}
        </a>
      )}

      {data.from_leads.length > 0 && (
        <section className={styles.group}>
          <h3>
            <Inbox size={14} aria-hidden /> Enviados nas captações
          </h3>
          <ul className={styles.list}>
            {data.from_leads.map((d) => (
              <li key={d.id} className={styles.row}>
                <FileIcon type={d.content_type} />
                <div className={styles.info}>
                  <a href={`/captacoes/${d.lead_id}/documentos/${d.id}`} download>
                    {d.original_name}
                  </a>
                  <span className={ui.sub}>
                    {d.station_code} · {d.uploaded_by} · {formatDateTime(d.created_at)} ·{" "}
                    {formatBytes(d.size_bytes)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function FileIcon({ type }: { type: string }) {
  return (
    <span className={styles.fileIcon} aria-hidden>
      {type.startsWith("image/") ? <ImageIcon size={18} /> : <FileText size={18} />}
    </span>
  );
}

function UploadForm({
  companyId,
  categories,
}: {
  companyId: string;
  categories: [DocumentCategory, string][];
}) {
  const [state, action, pending] = useActionState<Versioned, FormData>(
    versioned(uploadCompanyDocument, companyId),
    {},
  );
  return (
    <form key={state.version} action={action} className={styles.upload}>
      <label className={ui.field}>
        <span>Categoria</span>
        <select name="category" className={ui.input} defaultValue="cartao_cnpj">
          {categories.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className={ui.field}>
        <span>Título (opcional)</span>
        <input name="title" className={ui.input} placeholder="Ex.: Contrato social 2025" />
      </label>
      <label className={ui.field}>
        <span>Arquivo (PDF ou imagem, até {MAX_FILE_MB} MB)</span>
        <input name="file" type="file" accept={ACCEPT_ATTR} required className={styles.file} />
      </label>
      <div className={styles.uploadActions}>
        <button type="submit" className={ui.button} disabled={pending}>
          <Upload size={16} aria-hidden /> {pending ? "Enviando…" : "Enviar documento"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}

function DocumentRow({
  companyId,
  doc,
  canManage,
}: {
  companyId: string;
  doc: CompanyDocument;
  canManage: boolean;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const current = doc.versions[0];
  const archived = Boolean(doc.archived_at);
  const href = (versionId: string) =>
    `/empresas/${companyId}/documentos/${doc.id}/versoes/${versionId}`;

  return (
    <li className={`${styles.row} ${archived ? styles.archived : ""}`}>
      <FileIcon type={current.content_type} />
      <div className={styles.info}>
        <span className={styles.titleLine}>
          <strong>{doc.title}</strong>
          <span className={ui.chip}>v{current.version}</span>
          {archived && <span className={ui.badgeOff}>Arquivado</span>}
        </span>
        <span className={ui.sub}>
          {current.original_name} · {formatBytes(current.size_bytes)} · enviado por{" "}
          {current.uploaded_by.full_name} em {formatDateTime(current.created_at)}
        </span>

        {showHistory && (
          <ol className={styles.history}>
            {doc.versions.map((v) => (
              <li key={v.id}>
                <a href={href(v.id)} download>
                  v{v.version} · {v.original_name}
                </a>
                <span className={ui.sub}>
                  {v.uploaded_by.full_name} · {formatDateTime(v.created_at)}
                  {v.note ? ` · “${v.note}”` : ""}
                </span>
              </li>
            ))}
          </ol>
        )}

        {replacing && <ReplaceForm companyId={companyId} documentId={doc.id} />}
      </div>

      <div className={styles.actions}>
        <a className={ui.linkButton} href={href(current.id)} download title="Baixar versão atual">
          <Download size={15} aria-hidden /> Baixar
        </a>
        {!archived && (
          <button
            type="button"
            className={ui.linkButton}
            onClick={() => setReplacing((v) => !v)}
            aria-expanded={replacing}
          >
            <Upload size={15} aria-hidden /> Nova versão
          </button>
        )}
        {doc.versions.length > 1 && (
          <button
            type="button"
            className={ui.linkButton}
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
          >
            <History size={15} aria-hidden /> Histórico ({doc.versions.length})
          </button>
        )}
        {canManage &&
          (archived ? (
            <ConfirmButton
              danger={false}
              icon={<ArchiveRestore size={15} aria-hidden />}
              label="Restaurar"
              title="Restaurar documento?"
              description="Ele volta para a lista principal da empresa."
              confirmLabel="Restaurar"
              action={() => setCompanyDocumentArchived(companyId, doc.id, false)}
            />
          ) : (
            <ConfirmButton
              icon={<Archive size={15} aria-hidden />}
              label="Arquivar"
              title={`Arquivar “${doc.title}”?`}
              description="O documento sai da lista principal, mas nada é apagado: todas as versões continuam guardadas e ele pode ser restaurado."
              confirmLabel="Arquivar"
              action={() => setCompanyDocumentArchived(companyId, doc.id, true)}
            />
          ))}
      </div>
    </li>
  );
}

function ReplaceForm({ companyId, documentId }: { companyId: string; documentId: string }) {
  const [state, action, pending] = useActionState<Versioned, FormData>(
    versioned(replaceCompanyDocument, companyId, documentId),
    {},
  );
  return (
    <form key={state.version} action={action} className={styles.replace}>
      <input name="file" type="file" accept={ACCEPT_ATTR} required className={styles.file} />
      <input
        name="note"
        className={ui.input}
        placeholder="Motivo (ex.: documento atualizado, versão assinada)"
        maxLength={500}
      />
      <div className={styles.uploadActions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Enviando…" : "Enviar nova versão"}
        </button>
        <span className={ui.hint}>A versão anterior fica no histórico.</span>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
