"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { authedFetch } from "@/lib/auth";
import { validateFiles } from "@/lib/leads";
import type { CompanyDocument, FormState } from "@/lib/types";
import { runApi } from "./run";

const base = (companyId: string) => `/api/v1/companies/${encodeURIComponent(companyId)}`;

function singleFile(formData: FormData): File | string {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return "Selecione um arquivo.";
  const error = validateFiles([file]);
  return error ?? file;
}

export async function uploadCompanyDocument(
  companyId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const file = singleFile(formData);
  if (typeof file === "string") return { error: file };
  const body = new FormData();
  body.set("file", file, file.name);
  body.set("category", String(formData.get("category") ?? "outros"));
  const title = String(formData.get("title") ?? "").trim();
  if (title) body.set("title", title);

  const r = await runApi(() =>
    authedFetch<CompanyDocument>(`${base(companyId)}/documents`, { method: "POST", body }),
  );
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: `“${r.data.title}” enviado.` };
}

export async function replaceCompanyDocument(
  companyId: string,
  documentId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const file = singleFile(formData);
  if (typeof file === "string") return { error: file };
  const body = new FormData();
  body.set("file", file, file.name);
  const note = String(formData.get("note") ?? "").trim();
  if (note) body.set("note", note);

  const r = await runApi(() =>
    authedFetch<CompanyDocument>(
      `${base(companyId)}/documents/${encodeURIComponent(documentId)}/versions`,
      { method: "POST", body },
    ),
  );
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: `Nova versão (v${r.data.versions[0].version}) enviada.` };
}

export async function setCompanyDocumentArchived(
  companyId: string,
  documentId: string,
  archived: boolean,
): Promise<FormState> {
  const r = await runApi(() =>
    authedFetch<CompanyDocument>(
      `${base(companyId)}/documents/${encodeURIComponent(documentId)}/${archived ? "archive" : "restore"}`,
      { method: "POST", body: "{}" },
    ),
  );
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: archived ? "Documento arquivado." : "Documento restaurado." };
}

export async function deleteCompany(companyId: string): Promise<FormState> {
  const r = await runApi(() =>
    authedFetch<null>(base(companyId), { method: "DELETE" }),
  );
  if (!r.ok) return { error: r.error };
  redirect("/empresas?excluida=1");
}
