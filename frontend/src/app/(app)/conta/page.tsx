import { KeyRound, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CardHeader, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, getCurrentUser } from "@/lib/auth";
import { roleLabel } from "@/lib/roles";
import type { Station } from "@/lib/types";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Minha conta" };

/** Dados do próprio usuário e troca de senha — disponível para todos os perfis. */
export default function AccountPage() {
  return (
    <>
      <PageHeader title="Minha conta" subtitle="Seus dados de acesso e a troca da sua senha." />
      <Suspense fallback={<p className={ui.muted}>Carregando…</p>}>
        <AccountContent />
      </Suspense>
    </>
  );
}

async function AccountContent() {
  const user = await getCurrentUser();
  const station = user.station_id
    ? (await authedFetch<Station[]>("/api/v1/stations")).find((s) => s.id === user.station_id)
    : undefined;

  return (
    <div className={ui.twoCol}>
      <section className={ui.card}>
        <CardHeader
          icon={KeyRound}
          title="Trocar senha"
          description="Por segurança, confirme a senha atual."
        />
        <PasswordForm />
      </section>
      <section className={ui.card}>
        <CardHeader icon={UserRound} title="Seus dados" />
        <dl className={ui.dl} style={{ gridTemplateColumns: "1fr" }}>
          <div>
            <dt>Nome</dt>
            <dd>{user.full_name}</dd>
          </div>
          <div>
            <dt>E-mail de acesso</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Perfil</dt>
            <dd>{roleLabel(user.role)}</dd>
          </div>
          {station && (
            <div>
              <dt>Posto</dt>
              <dd>
                {station.code} — {station.name}
              </dd>
            </div>
          )}
          <div>
            <dt>Organização</dt>
            <dd>{user.organization.name}</dd>
          </div>
        </dl>
        <p className={ui.hint} style={{ marginTop: 16 }}>
          Para mudar nome, e-mail ou perfil, fale com{" "}
          {user.role === "admin" ? "outro administrador" : "o seu gestor"}.
        </p>
      </section>
    </div>
  );
}
