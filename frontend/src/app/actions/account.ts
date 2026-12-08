"use server";

import { authedFetch } from "@/lib/auth";
import type { FormState } from "@/lib/types";
import { runApi } from "./run";

/** Troca da própria senha (qualquer perfil). A senha nunca volta para o formulário. */
export async function changeOwnPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (!current || !next) return { error: "Preencha a senha atual e a nova senha." };
  if (next.length < 8) return { error: "A nova senha precisa ter pelo menos 8 caracteres." };
  if (next !== confirm) return { error: "A confirmação não confere com a nova senha." };

  const r = await runApi(() =>
    authedFetch<null>("/api/v1/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password: current, new_password: next }),
    }),
  );
  if (!r.ok) return { error: r.error };
  return { ok: "Senha alterada. Use a nova senha no próximo login." };
}
