"use client";

import {
  ChartColumn,
  Building2,
  Fuel,
  Inbox,
  LayoutDashboard,
  Settings2,
  SquareKanban,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { isActivePath, type NavIcon, type NavItem } from "@/lib/nav";
import styles from "./shell.module.css";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  inbox: SquareKanban,
  leads: Inbox,
  companies: Building2,
  stations: Fuel,
  users: Users,
  team: UserCog,
  analytics: ChartColumn,
  funnel: Settings2,
};

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Principal">
      {items.map((item, i) => {
        const active = isActivePath(pathname, item.href);
        const Icon = ICONS[item.icon];
        const showSection = item.section && item.section !== items[i - 1]?.section;
        return (
          <Fragment key={item.href}>
            {showSection && <span className={styles.navSection}>{item.section}</span>}
            <Link
              href={item.href}
              className={active ? styles.navActive : styles.navLink}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden />
              <span>{item.label}</span>
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
