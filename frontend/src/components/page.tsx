import { ArrowLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import ui from "./ui.module.css";

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <div className={ui.pageHeader}>
      <div>
        {back && (
          <Link href={back.href} className={ui.eyebrow}>
            <ArrowLeft size={14} aria-hidden /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {subtitle && <p className={ui.subtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={ui.headerActions}>{actions}</div>}
    </div>
  );
}

export function CardHeader({
  icon: Icon,
  title,
  description,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <div className={ui.cardHeader}>
      {Icon && (
        <span className={ui.cardIcon} aria-hidden>
          <Icon size={18} strokeWidth={1.9} />
        </span>
      )}
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={ui.empty}>
      <span className={ui.emptyIcon} aria-hidden>
        <Icon size={22} strokeWidth={1.7} />
      </span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return <span className={active ? ui.badge : ui.badgeOff}>{active ? "Ativo" : "Inativo"}</span>;
}

/** Asterisco de campo obrigatório. */
export function Req() {
  return (
    <span className={ui.req} aria-hidden>
      *
    </span>
  );
}
