"use client";

import { useState } from "react";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import { type Role, isStationRole, roleLabel } from "@/lib/roles";
import type { Station } from "@/lib/types";

/**
 * Perfil + posto. O seletor de posto só aparece para perfis de posto e some quando o
 * posto é fixo (gerente cadastrando a própria equipe).
 */
export function RoleStationFields({
  stations,
  allowedRoles,
  defaultRole,
  defaultStationId,
  roleDisabled = false,
  fixedStation = false,
}: {
  stations: Station[];
  allowedRoles: readonly Role[];
  defaultRole?: string;
  defaultStationId?: string | null;
  roleDisabled?: boolean;
  fixedStation?: boolean;
}) {
  const initial = defaultRole && (roleDisabled || allowedRoles.includes(defaultRole as Role))
    ? defaultRole
    : allowedRoles.includes("frentista")
      ? "frentista"
      : allowedRoles[0];
  const [role, setRole] = useState<string>(initial);
  const needsStation = isStationRole(role) && !fixedStation;
  // Postos inativos só aparecem se já forem o vínculo atual.
  const options = stations.filter((s) => s.is_active || s.id === defaultStationId);
  const stationGroup = allowedRoles.filter(isStationRole);
  const otherGroup = allowedRoles.filter((r) => !isStationRole(r));

  return (
    <>
      <label className={ui.field}>
        <span>
          Perfil <Req />
        </span>
        <select
          name="role"
          className={ui.input}
          value={role}
          onChange={(e) => setRole(e.target.value)}
          disabled={roleDisabled}
        >
          {roleDisabled && !allowedRoles.includes(role as Role) && (
            <option value={role}>{roleLabel(role)}</option>
          )}
          {stationGroup.length > 0 && (
            <optgroup label="Postos">
              {stationGroup.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </optgroup>
          )}
          {otherGroup.length > 0 && (
            <optgroup label="Comercial e administração">
              {otherGroup.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {/* Campo desabilitado não é enviado; garante o valor atual. */}
        {roleDisabled && <input type="hidden" name="role" value={role} />}
        {roleDisabled && <span className={ui.hint}>Você não pode alterar o próprio perfil.</span>}
      </label>
      {needsStation && (
        <label className={ui.field}>
          <span>
            Posto <Req />
          </span>
          <select
            name="station_id"
            className={ui.input}
            required
            defaultValue={defaultStationId ?? ""}
          >
            <option value="" disabled>
              Selecione o posto…
            </option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
                {s.is_active ? "" : " (inativo)"}
              </option>
            ))}
          </select>
          {options.length === 0 && (
            <span className={ui.fieldError}>Cadastre um posto ativo antes.</span>
          )}
        </label>
      )}
    </>
  );
}
