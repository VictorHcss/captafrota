"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import styles from "./shell.module.css";

/**
 * No computador, apenas mostra o conteúdo da barra lateral. No celular (via CSS), o
 * conteúdo fica recolhido atrás do botão "Menu" e fecha ao trocar de página.
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  // Fecha o menu quando a rota muda (ajuste de estado durante a renderização,
  // padrão recomendado pelo React em vez de um efeito).
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls="menu-principal"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        <span>{open ? "Fechar" : "Menu"}</span>
      </button>
      <div id="menu-principal" className={styles.menuPanel} data-open={open || undefined}>
        {children}
      </div>
    </>
  );
}
