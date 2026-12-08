"use client";

import { useActionState } from "react";
import { createStation } from "@/app/actions/stations";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import type { FormState } from "@/lib/types";
import { UFS } from "@/lib/ufs";

export function StationForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createStation, {});
  const v = state.values ?? {};

  return (
    <form action={action}>
      <div className={ui.formGrid} style={{ gridTemplateColumns: "1fr" }}>
        <label className={ui.field}>
          <span>
            Código <Req />
          </span>
          <input
            name="code"
            className={`${ui.input} ${ui.mono}`}
            required
            maxLength={30}
            placeholder="Ex.: P012"
            defaultValue={v.code}
          />
        </label>
        <label className={ui.field}>
          <span>
            Nome <Req />
          </span>
          <input
            name="name"
            className={ui.input}
            required
            minLength={2}
            placeholder="Ex.: Posto Rodovia Norte"
            defaultValue={v.name}
          />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 12 }}>
          <label className={ui.field}>
            <span>Cidade</span>
            <input name="city" className={ui.input} defaultValue={v.city} />
          </label>
          <label className={ui.field}>
            <span>UF</span>
            <select name="state" className={ui.input} defaultValue={v.state ?? ""}>
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Salvando…" : "Criar posto"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
