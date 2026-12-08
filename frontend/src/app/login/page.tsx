import { Building2, Inbox, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { BrandStripe } from "@/components/brand-stripe";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export const metadata: Metadata = { title: "Entrar" };

const HIGHLIGHTS = [
  { icon: Inbox, text: "Captações dos postos chegam direto ao comercial" },
  { icon: Building2, text: "Cadastro único de empresas e documentos, sem duplicidade" },
  { icon: ShieldCheck, text: "Cada perfil vê só o que precisa, com histórico de tudo" },
];

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <section className={styles.brandPanel}>
        {/* Símbolo grande, decorativo, ao fundo do painel. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG decorativo */}
        <img src="/brand/captafrota.svg" alt="" className={styles.watermark} aria-hidden />
        <div className={styles.brandLogo}>
          <Logo size={44} />
        </div>
        <div className={styles.pitch}>
          <span className={styles.kicker}>Indicações de clientes com frota</span>
          <h2>Do posto ao fechamento, em um só lugar.</h2>
          <ul>
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <span>
                  <Icon size={18} strokeWidth={1.8} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <BrandStripe />
          <p className={styles.footnote}>CaptaFrota · gestão de captações e oportunidades</p>
        </div>
      </section>

      <section className={styles.formPanel}>
        <div className={styles.formBox}>
          <div className={styles.mobileLogo}>
            <Logo size={40} />
          </div>
          <h1>Bem-vindo de volta</h1>
          <p className={styles.subtitle}>Entre com o e-mail e a senha fornecidos pelo seu gestor.</p>
          <LoginForm />
          <p className={styles.help}>
            Esqueceu a senha? Peça ao gerente do seu posto ou ao administrador para redefinir.
          </p>
        </div>
      </section>
    </main>
  );
}
