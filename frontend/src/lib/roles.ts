export const ROLES = [
  "admin",
  "gerente_comercial",
  "vendedor",
  "gerente_posto",
  "chefe_escritorio",
  "chefe_pista",
  "frentista",
] as const;

export type Role = (typeof ROLES)[number];

const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  gerente_comercial: "Gerente comercial",
  vendedor: "Vendedor",
  gerente_posto: "Gerente de posto",
  chefe_escritorio: "Chefe de escritório",
  chefe_pista: "Chefe de pista",
  frentista: "Frentista",
};

/** Espelha app/core/permissions.py no backend. */
export const STATION_ROLES: readonly Role[] = [
  "gerente_posto",
  "chefe_escritorio",
  "chefe_pista",
  "frentista",
];
/** Supervisores: acompanham todas as captações e indicadores do próprio posto. */
export const STATION_SUPERVISOR_ROLES: readonly Role[] = [
  "gerente_posto",
  "chefe_escritorio",
  "chefe_pista",
];
/** Equipe que o gerente de posto cadastra no próprio posto. */
export const STATION_TEAM_ROLES: readonly Role[] = ["chefe_escritorio", "chefe_pista", "frentista"];
export const MANAGEMENT_ROLES: readonly Role[] = ["admin"];
export const USER_MANAGER_ROLES: readonly Role[] = ["admin", "gerente_posto"];
export const COMMERCIAL_ROLES: readonly Role[] = ["admin", "gerente_comercial", "vendedor"];
/** Excluir empresas e arquivar documentos. */
export const COMPANY_MANAGER_ROLES: readonly Role[] = ["admin", "gerente_comercial"];
export const ANALYTICS_ROLES: readonly Role[] = ["admin", "gerente_comercial"];

export function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role;
}

export function isStationRole(role: string): boolean {
  return STATION_ROLES.includes(role as Role);
}

/** Perfis que o usuário logado pode atribuir ao cadastrar/editar alguém. */
export function assignableRoles(actorRole: Role): readonly Role[] {
  return actorRole === "gerente_posto" ? STATION_TEAM_ROLES : ROLES;
}
