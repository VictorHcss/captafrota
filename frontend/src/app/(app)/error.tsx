"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import ui from "@/components/ui.module.css";

/**
 * Tela de erro da área logada (convenção do Next: `error.tsx`). Aparece quando algo
 * falha ao carregar uma página — ex.: a API fora do ar — no lugar de uma tela quebrada.
 * O detalhe técnico vai para o console; o usuário vê uma mensagem clara e como seguir.
 */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className={ui.card} style={{ maxWidth: 560, margin: "48px auto", textAlign: "center" }}>
      <span
        aria-hidden
        style={{
          display: "inline-grid",
          placeItems: "center",
          width: 52,
          height: 52,
          borderRadius: 14,
          background: "var(--danger-soft)",
          color: "var(--danger)",
          marginBottom: 12,
        }}
      >
        <TriangleAlert size={24} />
      </span>
      <h1 style={{ margin: "0 0 6px", fontSize: "1.3rem" }}>Não foi possível carregar esta tela</h1>
      <p className={ui.muted} style={{ margin: "0 0 20px" }}>
        Pode ser uma instabilidade momentânea de conexão. Tente de novo; se continuar,
        avise o administrador{error.digest ? ` informando o código ${error.digest}` : ""}.
      </p>
      <div className={ui.actions} style={{ justifyContent: "center" }}>
        <button
          type="button"
          className={ui.button}
          onClick={() => (retry ? retry() : window.location.reload())}
        >
          <RefreshCw size={16} aria-hidden /> Tentar novamente
        </button>
        <Link href="/" className={ui.buttonSecondary}>
          Voltar ao painel
        </Link>
      </div>
    </div>
  );
}
