import { ANALYTICS_ROLES, COMMERCIAL_ROLES, MANAGEMENT_ROLES, type Role } from "./roles";

export type NavIcon =
  | "dashboard"
  | "inbox"
  | "leads"
  | "companies"
  | "stations"
  | "users"
  | "team"
  | "analytics"
  | "funnel";
export type NavItem = { href: string; label: string; icon: NavIcon; section?: string };

const ITEMS: (NavItem & { roles?: readonly Role[] })[] = [
  { href: "/", label: "Painel", icon: "dashboard" },
  { href: "/comercial", label: "Caixa de entrada", icon: "inbox", roles: COMMERCIAL_ROLES },
  { href: "/captacoes", label: "Captações", icon: "leads" },
  { href: "/empresas", label: "Empresas", icon: "companies", roles: COMMERCIAL_ROLES },
  { href: "/indicadores", label: "Indicadores", icon: "analytics", roles: ANALYTICS_ROLES },
  { href: "/usuarios", label: "Minha equipe", icon: "team", roles: ["gerente_posto"] },
  {
    href: "/postos",
    label: "Postos",
    icon: "stations",
    roles: MANAGEMENT_ROLES,
    section: "Administração",
  },
  {
    href: "/usuarios",
    label: "Usuários",
    icon: "users",
    roles: MANAGEMENT_ROLES,
    section: "Administração",
  },
  {
    href: "/configuracoes/funil",
    label: "Etapas do funil",
    icon: "funnel",
    roles: MANAGEMENT_ROLES,
    section: "Administração",
  },
];

export function navItemsFor(role: Role): NavItem[] {
  return ITEMS.filter((i) => !i.roles || i.roles.includes(role)).map((i) => ({
    href: i.href,
    label: i.label,
    icon: i.icon,
    ...(i.section ? { section: i.section } : {}),
  }));
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
