"use client";

import { useActionState } from "react";
import { createUser } from "@/app/actions/users";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import { type Role, assignableRoles } from "@/lib/roles";
import type { FormState, Station } from "@/lib/types";
import { RoleStationFields } from "./user-fields";

export function CreateUserForm({ stations, actorRole }: { stations: Station[]; actorRole: Role }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createUser, {});
  const v = state.values ?? {};

  return (
    <form action={action}>
      <div className={ui.formGrid} style={{ gridTemplateColumns: "1fr" }}>
        <label className={ui.field}>
          <span>
            Nome completo <Req />
          </span>
          <input name="full_name" className={ui.input} required defaultValue={v.full_name} />
        </label>
        <label className={ui.field}>
          <span>
            E-mail <Req />
          </span>
          <input
            name="email"
            type="email"
            className={ui.input}
            required
            autoComplete="off"
            defaultValue={v.email}
          />
        </label>
        <label className={ui.field}>
          <span>
            Senha inicial <Req />
          </span>
          <input
            name="password"
            type="password"
            className={ui.input}
            required
            minLength={8}
            autoComplete="new-password"
          />
          <span className={ui.hint}>Mínimo de 8 caracteres.</span>
        </label>
        {/* key remonta os campos para aplicar os valores devolvidos após erro */}
        <RoleStationFields
          key={`${v.role}-${v.station_id}`}
          stations={stations}
          allowedRoles={assignableRoles(actorRole)}
          fixedStation={actorRole === "gerente_posto"}
          defaultRole={v.role}
          defaultStationId={v.station_id}
        />
      </div>
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Salvando…" : "Criar usuário"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
