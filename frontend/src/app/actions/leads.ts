"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { authedFetch, getCurrentUser } from "@/lib/auth";
import { isValidCnpj, normalizeCnpj } from "@/lib/cnpj";
import { formValues, optional, required } from "@/lib/form";
import { validateFiles } from "@/lib/leads";
import { isStationRole } from "@/lib/roles";
import type {
  CnpjCheck,
  FormState,
  LeadDetail,
  LeadDocument,
  LeadDocumentCategory,
} from "@/lib/types";
import { runApi } from "./run";

/** Pré-verificação do CNPJ enquanto o usuário preenche o formulário. */
export async function checkCnpj(cnpj: string): Promise<CnpjCheck | null> {
  const normalized = normalizeCnpj(cnpj);
  if (!isValidCnpj(normalized)) return null;
  const result = await runApi(() =>
    authedFetch<CnpjCheck>(`/api/v1/leads/check-cnpj?cnpj=${encodeURIComponent(normalized)}`),
  );
  return result.ok ? result.data : null;
}

type Upload = { file: File; category: LeadDocumentCategory };

function filesFrom(formData: FormData, field = "documents"): File[] {
  return formData
    .getAll(field)
    .filter((f): f is File => f instanceof File && f.size > 0 && f.name !== "undefined");
}

/** Arquivos de cada campo do formulário, com a categoria certa. */
function categorizedFiles(formData: FormData): Upload[] {
  return [
    ...filesFrom(formData, "doc_contrato_social").map((file) => ({
      file,
      category: "contrato_social" as const,
    })),
    ...filesFrom(formData, "doc_crlv").map((file) => ({ file, category: "crlv" as const })),
    ...filesFrom(formData, "documents").map((file) => ({ file, category: "outro" as const })),
  ];
}

async function uploadAll(leadId: string, uploads: Upload[]): Promise<string[]> {
  const failures: string[] = [];
  for (const { file, category } of uploads) {
    const body = new FormData();
    body.set("file", file, file.name);
    body.set("category", category);
    try {
      await authedFetch<LeadDocument>(`/api/v1/leads/${leadId}/documents`, {
        method: "POST",
        body,
      });
    } catch (err) {
      failures.push(`${file.name}: ${err instanceof ApiError ? err.message : "erro no envio"}`);
    }
  }
  return failures;
}

export async function createLead(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const user = await getCurrentUser();

  const cnpj = required(values, "cnpj");
  if (!isValidCnpj(cnpj)) return { error: "CNPJ inválido. Confira os dígitos.", values };

  const qualification = optional(values, "qualification");
  if (!qualification) return { error: "Escolha o tipo de indicação.", values };
  if (filesFrom(formData, "doc_contrato_social").length > 1) {
    return { error: "Anexe só 1 arquivo de contrato social.", values };
  }
  if (filesFrom(formData, "doc_crlv").length > 2) {
    return { error: "Anexe no máximo 2 arquivos de CRLV.", values };
  }
  const uploads = categorizedFiles(formData);
  const fileError = validateFiles(uploads.map((u) => u.file));
  if (fileError) return { error: fileError, values };

  const highway = optional(values, "frequent_highway");
  const result = await runApi(() =>
    authedFetch<LeadDetail>("/api/v1/leads", {
      method: "POST",
      body: JSON.stringify({
        qualification,
        cnpj,
        legal_name: required(values, "legal_name"),
        trade_name: optional(values, "trade_name"),
        contact_name: optional(values, "contact_name"),
        phone: optional(values, "phone"),
        secondary_phone: optional(values, "secondary_phone"),
        frequent_highway: highway === null ? null : highway === "sim",
        interest_level: optional(values, "interest_level"),
        notes: optional(values, "notes"),
        station_id: isStationRole(user.role) ? null : optional(values, "station_id"),
        referred_by_id: optional(values, "referred_by_id"),
      }),
    }),
  );
  if (!result.ok) return { error: result.error, values };

  // A captação já está salva; falhas de upload não a desfazem e podem ser reenviadas.
  const failures = await uploadAll(result.data.id, uploads);
  const params = new URLSearchParams({ registrada: "1" });
  if (failures.length) params.set("falhas", String(failures.length));
  redirect(`/captacoes/${result.data.id}?${params}`);
}

export async function addLeadDocuments(
  leadId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const category = (optional(formValues(formData), "category") ?? "outro") as LeadDocumentCategory;
  const files = filesFrom(formData);
  if (files.length === 0) return { error: "Selecione ao menos um arquivo." };
  const fileError = validateFiles(files);
  if (fileError) return { error: fileError };

  const failures = await uploadAll(
    leadId,
    files.map((file) => ({ file, category })),
  );
  refresh();
  if (failures.length) return { error: failures.join(" · ") };
  return { ok: files.length === 1 ? "Documento enviado." : `${files.length} documentos enviados.` };
}
