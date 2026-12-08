import { LogOut } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { logout } from "@/app/actions/auth";
import { BrandStripe } from "@/components/brand-stripe";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { initials, navItemsFor } from "@/lib/nav";
import { roleLabel } from "@/lib/roles";
import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";
import styles from "./shell.module.css";

/**
 * Estrutura da área logada: barra lateral (menu por perfil, organização, usuário) e
 * conteúdo. No celular, a barra lateral vira uma barra superior com botão "Menu".
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <span className={styles.stripe}>
          <BrandStripe height={3} />
        </span>
        <Link href="/" className={styles.brand} aria-label="CaptaFrota — Painel">
          <Logo size={34} />
        </Link>
        <Suspense fallback={<SidebarSkeleton />}>
          <SidebarContent />
        </Suspense>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

async function SidebarContent() {
  // Conteúdo por usuário: renderiza só na requisição (nada aqui pode ser pré-renderizado).
  await connection();
  const user = await getCurrentUser();
  return (
    <MobileMenu>
      <span className={styles.org} title="Organização">
        {user.organization.name}
      </span>
      <NavLinks items={navItemsFor(user.role)} />
      <div className={styles.userCard}>
        <Link href="/conta" className={styles.account} title="Minha conta (dados e senha)">
          <span className={styles.avatar} aria-hidden>
            {initials(user.full_name)}
          </span>
          <span className={styles.userInfo}>
            <span className={styles.userName}>{user.full_name}</span>
            <span className={styles.userRole}>{roleLabel(user.role)} · Minha conta</span>
          </span>
        </Link>
        <form action={logout}>
          <button type="submit" className={styles.logout} title="Sair" aria-label="Sair">
            <LogOut size={17} strokeWidth={1.8} />
          </button>
        </form>
      </div>
    </MobileMenu>
  );
}

function SidebarSkeleton() {
  return (
    <div className={styles.nav} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className={styles.navSkeleton} />
      ))}
    </div>
  );
}
