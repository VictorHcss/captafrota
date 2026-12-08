"use client";

import { useActionState } from "react";
import { changeOwnPassword } from "@/app/actions/account";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import type { FormState } from "@/lib/types";

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changeOwnPassword, {});
  return (
    <form action={action}>
      <div className={ui.formGrid} style={{ gridTemplateColumns: "1fr" }}>
        <label className={ui.field}>
          <span>
            Senha atual <Req />
          </span>
          <input
            name="current_password"
            type="password"
            className={ui.input}
            autoComplete="current-password"
            required
          />
        </label>
        <label className={ui.field}>
          <span>
            Nova senha <Req />
          </span>
          <input
            name="new_password"
            type="password"
            className={ui.input}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <span className={ui.hint}>Mínimo de 8 caracteres. Evite datas e nomes.</span>
        </label>
        <label className={ui.field}>
          <span>
            Confirme a nova senha <Req />
          </span>
          <input
            name="confirm_password"
            type="password"
            className={ui.input}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
      </div>
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Salvando…" : "Trocar senha"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
