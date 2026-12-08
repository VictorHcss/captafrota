import { UserCog } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardHeader, PageHeader, StatusBadge } from "@/components/page";
import ui from "@/components/ui.module.css";
import { ApiError } from "@/lib/api";
import { authedFetch, requireRole } from "@/lib/auth";
import { USER_MANAGER_ROLES } from "@/lib/roles";
import type { Station, User } from "@/lib/types";
import { EditUserForm } from "./edit-user-form";

export const metadata: Metadata = { title: "Editar usuário" };

export default function EditUserPage({ params }: PageProps<"/usuarios/[id]">) {
  return (
    <Suspense fallback={<p className={ui.muted}>Carregando…</p>}>
      <EditUserContent params={params} />
    </Suspense>
  );
}

async function EditUserContent({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole(USER_MANAGER_ROLES);
  const { id } = await params;

  let user: User;
  let stations: Station[];
  try {
    [user, stations] = await Promise.all([
      authedFetch<User>(`/api/v1/users/${encodeURIComponent(id)}`),
      authedFetch<Station[]>("/api/v1/stations"),
    ]);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 422)) notFound();
    throw err;
  }

  return (
    <>
      <PageHeader
        back={{ href: "/usuarios", label: me.role === "gerente_posto" ? "Minha equipe" : "Usuários" }}
        title={user.full_name}
        subtitle={
          <span className={ui.primaryCell}>
            {user.email} <StatusBadge active={user.is_active} />
          </span>
        }
      />
      <section className={ui.card} style={{ maxWidth: 760 }}>
        <CardHeader icon={UserCog} title="Dados de acesso" />
        <EditUserForm
          user={user}
          stations={stations}
          isSelf={user.id === me.id}
          actorRole={me.role}
        />
      </section>
    </>
  );
}
