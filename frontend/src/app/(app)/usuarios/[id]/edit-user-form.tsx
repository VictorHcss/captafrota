"use client";

import { useActionState } from "react";
import { updateUser } from "@/app/actions/users";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import { type Role, assignableRoles } from "@/lib/roles";
import type { FormState, Station, User } from "@/lib/types";
import { RoleStationFields } from "../user-fields";

export function EditUserForm({
  user,
  stations,
  isSelf,
  actorRole,
}: {
  user: User;
  stations: Station[];
  isSelf: boolean;
  actorRole: Role;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateUser.bind(null, user.id),
    {},
  );
  const v = state.values;
  const role = v?.role ?? user.role;
  const stationId = v ? (v.station_id ?? null) : user.station_id;

  return (
    <form action={action}>
      <div className={ui.formGrid}>
        <label className={`${ui.field} ${ui.span2}`}>
          <span>
            Nome completo <Req />
          </span>
          <input
            name="full_name"
            className={ui.input}
            required
            defaultValue={v?.full_name ?? user.full_name}
          />
        </label>
        <RoleStationFields
          key={`${role}-${stationId}`}
          stations={stations}
          allowedRoles={assignableRoles(actorRole)}
          fixedStation={actorRole === "gerente_posto"}
          defaultRole={role}
          defaultStationId={stationId}
          roleDisabled={isSelf}
        />
        <label className={ui.field}>
          <span>Nova senha</span>
          <input
            name="password"
            type="password"
            className={ui.input}
            minLength={8}
            autoComplete="new-password"
            placeholder="Deixe em branco para manter"
          />
          <span className={ui.hint}>Preencha só para redefinir.</span>
        </label>
      </div>
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Salvando…" : "Salvar alterações"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
