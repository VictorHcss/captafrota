"use server";

import { refresh } from "next/cache";
import { authedFetch } from "@/lib/auth";
import { formValues, optional, required } from "@/lib/form";
import { isStationRole } from "@/lib/roles";
import type { FormState, User } from "@/lib/types";
import { runApi, withoutPassword } from "./run";

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const role = required(values, "role");
  const result = await runApi(() =>
    authedFetch<User>("/api/v1/users", {
      method: "POST",
      body: JSON.stringify({
        email: required(values, "email"),
        full_name: required(values, "full_name"),
        password: values.password ?? "",
        role,
        station_id: isStationRole(role) ? optional(values, "station_id") : null,
      }),
    }),
  );
  // A senha nunca volta para o formulário.
  const safeValues = withoutPassword(values);
  if (!result.ok) return { error: result.error, values: safeValues };
  refresh();
  return { ok: `Usuário ${result.data.email} criado.` };
}

export async function updateUser(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const role = required(values, "role");
  const body: Record<string, unknown> = {
    full_name: required(values, "full_name"),
    role,
  };
  // Sem o campo (posto fixo do gerente), o posto não é enviado e fica como está.
  if ("station_id" in values || !isStationRole(role)) {
    body.station_id = isStationRole(role) ? optional(values, "station_id") : null;
  }
  const password = values.password ?? "";
  if (password) body.password = password;

  const result = await runApi(() =>
    authedFetch<User>(`/api/v1/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  );
  const safeValues = withoutPassword(values);
  if (!result.ok) return { error: result.error, values: safeValues };
  refresh();
  return {
    ok: password ? "Alterações salvas e senha redefinida." : "Alterações salvas.",
    values: safeValues,
  };
}

export async function setUserActive(id: string, active: boolean): Promise<void> {
  await authedFetch<User>(`/api/v1/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ is_active: active }),
  });
  refresh();
}
