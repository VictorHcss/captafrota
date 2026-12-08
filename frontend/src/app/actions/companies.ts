"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { authedFetch } from "@/lib/auth";
import { isValidCnpj } from "@/lib/cnpj";
import { COMMERCIAL_FORM_FIELDS, parseCommercialForm } from "@/lib/commercial-form";
import { formValues, optional, required } from "@/lib/form";
import type { Company, FormState } from "@/lib/types";
import { runApi } from "./run";

const OPTIONAL_FIELDS = [
  "trade_name",
  "registration_status",
  "contact_name",
  "email",
  "phone",
  "zip_code",
  "street",
  "number",
  "complement",
  "district",
  "city",
  "notes",
] as const;

function companyBody(values: Record<string, string>) {
  const body: Record<string, string | null> = { legal_name: required(values, "legal_name") };
  for (const field of OPTIONAL_FIELDS) body[field] = optional(values, field);
  body.state = optional(values, "state")?.toUpperCase() ?? null;
  return body;
}

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const cnpj = required(values, "cnpj");
  if (!isValidCnpj(cnpj)) return { error: "CNPJ inválido. Confira os dígitos.", values };

  const result = await runApi(() =>
    authedFetch<Company>("/api/v1/companies", {
      method: "POST",
      body: JSON.stringify({ cnpj, ...companyBody(values) }),
    }),
  );
  if (!result.ok) return { error: result.error, values };
  redirect(`/empresas/${result.data.id}?criada=1`);
}

export async function updateCompany(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const result = await runApi(() =>
    authedFetch<Company>(`/api/v1/companies/${id}`, {
      method: "PATCH",
      body: JSON.stringify(companyBody(values)),
    }),
  );
  if (!result.ok) return { error: result.error, values };
  refresh();
  return { ok: "Alterações salvas.", values };
}

/** Grava a ficha comercial (campos definidos em lib/commercial-form.ts). */
export async function saveCommercialForm(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = parseCommercialForm(COMMERCIAL_FORM_FIELDS, formData);
  if ("error" in parsed) return { error: parsed.error, values };
  const result = await runApi(() =>
    authedFetch<Company>(`/api/v1/companies/${id}/commercial-form`, {
      method: "PUT",
      body: JSON.stringify({ values: parsed.values }),
    }),
  );
  if (!result.ok) return { error: result.error, values };
  refresh();
  return { ok: "Ficha comercial salva.", values };
}
