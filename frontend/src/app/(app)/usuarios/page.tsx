import { Fuel, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { setUserActive } from "@/app/actions/users";
import { CardHeader, PageHeader, StatusBadge } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, requireRole } from "@/lib/auth";
import { initials } from "@/lib/nav";
import { USER_MANAGER_ROLES, roleLabel } from "@/lib/roles";
import type { Station, User } from "@/lib/types";
import { CreateUserForm } from "./create-user-form";

export const metadata: Metadata = { title: "Usuários" };

export default function UsersPage() {
  return (
    <Suspense fallback={<p className={ui.muted}>Carregando usuários…</p>}>
      <UsersContent />
    </Suspense>
  );
}

async function UsersContent() {
  const me = await requireRole(USER_MANAGER_ROLES);
  const isStationManager = me.role === "gerente_posto";
  const [users, stations] = await Promise.all([
    authedFetch<User[]>("/api/v1/users"),
    authedFetch<Station[]>("/api/v1/stations"),
  ]);
  const stationById = new Map(stations.map((s) => [s.id, s]));
  const myStation = me.station_id ? stationById.get(me.station_id) : undefined;

  return (
    <>
      {isStationManager ? (
        <PageHeader
          title="Minha equipe"
          subtitle={`Chefes de escritório, chefes de pista e frentistas do ${
            myStation ? `${myStation.code} — ${myStation.name}` : "seu posto"
          }.`}
        />
      ) : (
        <PageHeader
          title="Usuários"
          subtitle="Gerentes de posto, equipe comercial e demais usuários da organização."
        />
      )}
    <div className={ui.twoCol}>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th>Usuário</th>
              <th>Perfil</th>
              <th>Posto</th>
              <th>Situação</th>
              <th className={ui.cellRight}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const station = u.station_id ? stationById.get(u.station_id) : undefined;
              return (
                <tr key={u.id}>
                  <td>
                    <div className={ui.primaryCell}>
                      <span className={ui.avatarSm} aria-hidden>
                        {initials(u.full_name)}
                      </span>
                      <span>
                        <Link href={`/usuarios/${u.id}`}>{u.full_name}</Link>
                        <span className={ui.sub}>{u.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={ui.chip}>{roleLabel(u.role)}</span>
                  </td>
                  <td>
                    {station ? (
                      <span className={ui.primaryCell}>
                        <Fuel size={14} className={ui.muted} aria-hidden />
                        {station.code} · {station.name}
                      </span>
                    ) : (
                      <span className={ui.muted}>—</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge active={u.is_active} />
                  </td>
                  <td className={ui.cellRight}>
                    {u.id === me.id || (isStationManager && u.role === "gerente_posto") ? (
                      <span className={ui.badgeInfo}>{u.id === me.id ? "Você" : "Gerente"}</span>
                    ) : (
                      <form action={setUserActive.bind(null, u.id, !u.is_active)}>
                        <button
                          type="submit"
                          className={u.is_active ? ui.linkDanger : ui.linkButton}
                        >
                          {u.is_active ? "Desativar" : "Reativar"}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className={ui.card}>
        <CardHeader
          icon={UserPlus}
          title={isStationManager ? "Novo membro da equipe" : "Novo usuário"}
          description={
            isStationManager
              ? "A pessoa fica vinculada ao seu posto."
              : "Cadastre aqui os gerentes de posto; eles cadastram a própria equipe."
          }
        />
        <CreateUserForm stations={stations} actorRole={me.role} />
      </section>
    </div>
    </>
  );
}
