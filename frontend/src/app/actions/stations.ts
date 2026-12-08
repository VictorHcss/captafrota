"use server";

import { refresh } from "next/cache";
import { authedFetch } from "@/lib/auth";
import { formValues, optional, required } from "@/lib/form";
import type { FormState, Station } from "@/lib/types";
import { runApi } from "./run";

export async function createStation(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const result = await runApi(() =>
    authedFetch<Station>("/api/v1/stations", {
      method: "POST",
      body: JSON.stringify({
        code: required(values, "code"),
        name: required(values, "name"),
        city: optional(values, "city"),
        state: optional(values, "state")?.toUpperCase() ?? null,
      }),
    }),
  );
  if (!result.ok) return { error: result.error, values };
  refresh();
  return { ok: `Posto ${result.data.code} criado.` };
}

export async function setStationActive(id: string, active: boolean): Promise<void> {
  await authedFetch<Station>(`/api/v1/stations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ is_active: active }),
  });
  refresh();
}
