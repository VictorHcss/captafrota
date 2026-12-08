import Link from "next/link";
import { BrandStripe } from "@/components/brand-stripe";
import { Logo } from "@/components/logo";
import ui from "@/components/ui.module.css";

/** Página 404: endereço inexistente ou item que o usuário não pode ver. */
export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <div className={ui.card} style={{ maxWidth: 460, width: "100%", textAlign: "center" }}>
        <Logo size={40} />
        <div style={{ margin: "20px 0 16px" }}>
          <BrandStripe />
        </div>
        <h1 style={{ margin: "0 0 6px", fontSize: "1.4rem" }}>Página não encontrada</h1>
        <p className={ui.muted} style={{ margin: "0 0 20px" }}>
          O endereço não existe ou você não tem acesso a este conteúdo.
        </p>
        <Link href="/" className={ui.button}>
          Ir para o painel
        </Link>
      </div>
    </main>
  );
}
