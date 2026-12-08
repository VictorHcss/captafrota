import { Building2, ChevronLeft, ChevronRight, CircleCheck, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import { authedFetch, requireRole } from "@/lib/auth";
import { COMMERCIAL_ROLES } from "@/lib/roles";
import type { CompanyPage } from "@/lib/types";

export const metadata: Metadata = { title: "Empresas" };

const PAGE_SIZE = 25;

export default function CompaniesPage({ searchParams }: PageProps<"/empresas">) {
  return (
    <>
      <PageHeader
        title="Empresas"
        subtitle="Cadastro central — uma ficha por CNPJ."
        actions={
          <Link href="/empresas/nova" className={ui.button}>
            <Plus size={17} aria-hidden /> Nova empresa
          </Link>
        }
      />
      <Suspense fallback={<p className={ui.muted}>Carregando empresas…</p>}>
        <CompaniesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function CompaniesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(COMMERCIAL_ROLES);
  const sp = await searchParams;
  const q = first(sp.q).trim();
  const page = Math.max(1, Number.parseInt(first(sp.pagina), 10) || 1);

  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
  });
  if (q) params.set("q", q);
  const data = await authedFetch<CompanyPage>(`/api/v1/companies?${params}`);
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (p > 1) next.set("pagina", String(p));
    const s = next.toString();
    return s ? `/empresas?${s}` : "/empresas";
  };

  return (
    <>
      {sp.excluida && (
        <div className={ui.banner} role="status">
          <CircleCheck size={18} aria-hidden /> Empresa excluída.
        </div>
      )}
      <div className={ui.toolbar}>
        <form className={ui.search} role="search">
          <Search size={17} className={ui.searchIcon} aria-hidden />
          <input
            name="q"
            className={ui.searchInput}
            defaultValue={q}
            placeholder="Razão social, nome fantasia ou CNPJ"
            aria-label="Buscar empresas"
          />
          <button type="submit" className={ui.buttonSecondary}>
            Buscar
          </button>
        </form>
        {q && (
          <Link href="/empresas" className={ui.linkButton}>
            Limpar busca
          </Link>
        )}
      </div>

      <div className={ui.tableWrap}>
        {data.items.length === 0 ? (
          q ? (
            <EmptyState icon={Search} title="Nada encontrado">
              Nenhuma empresa corresponde a “{q}”. Confira o CNPJ ou cadastre uma nova.
            </EmptyState>
          ) : (
            <EmptyState icon={Building2} title="Nenhuma empresa cadastrada">
              As empresas cadastradas aqui serão a referência para identificar captações
              duplicadas.
            </EmptyState>
          )
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>CNPJ</th>
                <th>Cidade/UF</th>
                <th>Situação</th>
                <th>Cadastro</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className={ui.primaryCell}>
                      <span className={ui.avatarSm} aria-hidden>
                        <Building2 size={15} />
                      </span>
                      <span>
                        <Link href={`/empresas/${c.id}`}>{c.trade_name ?? c.legal_name}</Link>
                        {c.trade_name && <span className={ui.sub}>{c.legal_name}</span>}
                      </span>
                    </div>
                  </td>
                  <td className={ui.mono}>{c.cnpj_formatted}</td>
                  <td>
                    {[c.city, c.state].filter(Boolean).join(" / ") || (
                      <span className={ui.muted}>—</span>
                    )}
                  </td>
                  <td>
                    {c.registration_status ? (
                      <span className={ui.chip}>{c.registration_status}</span>
                    ) : (
                      <span className={ui.muted}>—</span>
                    )}
                  </td>
                  <td className={ui.muted}>
                    {new Date(c.created_at).toLocaleDateString("pt-BR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data.total > 0 && (
        <div className={ui.pagination}>
          <span className={ui.muted}>
            {data.total} {data.total === 1 ? "empresa" : "empresas"}
            {pages > 1 && ` · página ${page} de ${pages}`}
          </span>
          {pages > 1 && (
            <span className={ui.headerActions}>
              {page > 1 && (
                <Link href={pageHref(page - 1)} className={ui.buttonSecondary}>
                  <ChevronLeft size={16} aria-hidden /> Anterior
                </Link>
              )}
              {page < pages && (
                <Link href={pageHref(page + 1)} className={ui.buttonSecondary}>
                  Próxima <ChevronRight size={16} aria-hidden />
                </Link>
              )}
            </span>
          )}
        </div>
      )}
    </>
  );
}
