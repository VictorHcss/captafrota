# Guia de desenvolvimento do CaptaFrota

Um guia para **entender, executar e evoluir** o sistema por conta própria, do básico ao
avançado, sempre com exemplos do próprio código. Leia na ordem na primeira vez; depois,
use como consulta. A visão de conjunto está em [ARQUITETURA.md](ARQUITETURA.md).

**Sumário**
1. [As tecnologias e por que foram escolhidas](#1-as-tecnologias-e-por-que-foram-escolhidas)
2. [Executar o projeto no seu computador](#2-executar-o-projeto-no-seu-computador)
3. [O caminho de um pedido, do clique ao banco](#3-o-caminho-de-um-pedido-do-clique-ao-banco)
4. [Backend: rotas, serviços, modelos](#4-backend-rotas-serviços-modelos)
5. [Banco de dados e migrações](#5-banco-de-dados-e-migrações)
6. [Frontend: páginas, componentes e Server Actions](#6-frontend-páginas-componentes-e-server-actions)
7. [Login e permissões](#7-login-e-permissões)
8. [Exemplo completo: adicionar um campo novo](#8-exemplo-completo-adicionar-um-campo-novo)
9. [Exemplo completo: nova tabela com relacionamento](#9-exemplo-completo-nova-tabela-com-relacionamento)
10. [Testes automatizados](#10-testes-automatizados)
11. [Encontrar e corrigir erros](#11-encontrar-e-corrigir-erros)
12. [Git: salvando o trabalho](#12-git-salvando-o-trabalho)
13. [Preparar para produção](#13-preparar-para-produção)

---

## 1. As tecnologias e por que foram escolhidas

| Camada | Tecnologia | Por quê | Alternativas comuns |
|---|---|---|---|
| Interface | **Next.js 16 + React 19 + TypeScript** | Páginas renderizadas no servidor (rápidas no celular), formulários com Server Actions, tipagem que pega erros antes de rodar. | Vite + React (SPA), Vue/Nuxt, Angular |
| Estilo | **CSS Modules + variáveis CSS** | Sem biblioteca extra; cada componente tem seu CSS; a marca fica em um lugar (`globals.css`). | Tailwind, styled-components |
| API | **Python + FastAPI** | Valida entrada automaticamente, gera documentação em `/docs`, rápido e simples de ler. | Django REST, Node/NestJS |
| Validação | **Pydantic** | Define o formato dos dados uma vez e recusa o que não bate. | Marshmallow |
| Banco | **PostgreSQL** | Confiável, gratuito, ótimo para dados relacionais (empresa → captação → card). | MySQL, SQL Server |
| ORM | **SQLAlchemy 2** | Escreve consultas em Python com segurança contra SQL injection. | Django ORM, SQLModel |
| Migrações | **Alembic** | Histórico versionado de mudanças no banco, aplicável em qualquer ambiente. | Flyway |
| Testes | **Pytest**, **Vitest**, **Playwright** | Backend, componentes da interface e navegador real, respectivamente. | unittest, Jest, Cypress |
| Infra | **Docker Compose**, **GitHub Actions** | Sobe tudo com um comando; roda os testes a cada envio. | — |

## 2. Executar o projeto no seu computador

Pré-requisitos: **Python 3.12+**, **Node 22+**, **Docker Desktop** e **Git**.

```powershell
# 1) Banco de dados (container PostgreSQL)
cd C:\caminho\captafrota
docker compose up -d db

# 2) Backend (primeira vez)
cd backend
py -3.12 -m venv .venv                       # cria o ambiente isolado do Python
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
Copy-Item .env.example .env                   # configurações locais
.\.venv\Scripts\alembic.exe upgrade head      # cria/atualiza as tabelas
$env:CF_DEMO_PASSWORD = "demo-cf-2026"
.\.venv\Scripts\python.exe -m app.cli seed-demo --reset   # dados fictícios
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload   # API em http://localhost:8000

# 3) Frontend (em outro terminal)
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev                                   # sistema em http://localhost:3000
```

**No dia a dia (depois da primeira instalação), um comando só**, na pasta raiz, com o Docker
Desktop aberto:

```powershell
npm run dev
```

O script [`scripts/dev.mjs`](../scripts/dev.mjs) sobe o banco, aplica as migrações e liga o
backend e o frontend no mesmo terminal. Os logs aparecem marcados com `[api]` e `[web]`, e
`Ctrl+C` desliga os dois. Se a porta 8000 ou 3000 já estiver ocupada (backend ou frontend
aberto em outro terminal), ele avisa e não sobe. Para usar outras portas:
`$env:BACKEND_PORT = "8001"; $env:FRONTEND_PORT = "3001"; npm run dev`.

Entre com `admin@rede-demo.example.com` e a senha de `CF_DEMO_PASSWORD`. A documentação
interativa da API fica em **http://localhost:8000/docs**: dá para testar cada rota ali.

| Comando | Para quê |
|---|---|
| `npm run dev` (na raiz) | banco + migrações + backend + frontend, tudo junto |
| `--reload` no uvicorn | reinicia a API sozinho quando você salva um arquivo `.py` |
| `npm run dev` | o Next recompila a página ao salvar |
| `alembic upgrade head` | aplica migrações pendentes |
| `python -m app.cli seed-demo --reset` | recria a demonstração do zero |

## 3. O caminho de um pedido, do clique ao banco

Exemplo real: o gestor clica em **"Excluir esta empresa"**.

**1. Botão (navegador)** — `frontend/src/app/(app)/empresas/[id]/page.tsx`
```tsx
<ConfirmButton
  label="Excluir esta empresa"
  title={`Excluir ${company.trade_name ?? company.legal_name}?`}
  confirmLabel="Excluir definitivamente"
  action={deleteCompany.bind(null, company.id)}   // ← Server Action
/>
```
O `ConfirmButton` abre a confirmação e, ao confirmar, chama `deleteCompany`.

**2. Server Action (servidor do Next)** — `frontend/src/app/actions/company-documents.ts`
```ts
export async function deleteCompany(companyId: string): Promise<FormState> {
  const r = await runApi(() => authedFetch<null>(base(companyId), { method: "DELETE" }));
  if (!r.ok) return { error: r.error };        // ex.: "A empresa tem 3 captações…"
  redirect("/empresas?excluida=1");
}
```
`authedFetch` (em `lib/auth.ts`) lê o cookie de sessão e manda o token para a API.

**3. Rota da API** — `backend/app/api/v1/companies.py`
```python
Manager = Annotated[User, Depends(require_roles(*COMPANY_MANAGER_ROLES))]

@router.delete("/{company_id}", status_code=204)
def delete_company(company_id: uuid.UUID, db: DbSession, current: Manager, storage: Storage):
    CompanyService(db).delete(current.organization_id, company_id, storage)
    return Response(status_code=204)
```
- `Depends(require_roles(...))`: se o perfil não puder, a API responde **403** sem nem
  chegar no serviço.
- `company_id: uuid.UUID`: um id malformado já é recusado com **422**.

**4. Serviço (regra de negócio)** — `backend/app/services/company.py`
```python
leads = self.db.scalar(select(func.count()).where(Lead.company_id == company.id)) or 0
if leads:
    raise ConflictError("A empresa tem N captação(ões)… não pode ser excluída…")
```
`ConflictError` vira **409** em `main.py`, e a mensagem aparece para o usuário na confirmação.

**5. Banco** — o SQLAlchemy gera o `DELETE` e o `commit()` grava. Os arquivos só são
apagados do disco **depois** do commit: se o banco falhar, nada some.

## 4. Backend: rotas, serviços, modelos

| Pasta | Pergunta que responde | Exemplo |
|---|---|---|
| `api/v1/` | "Que endereço chamo e com que dados?" | `POST /api/v1/leads` |
| `schemas/` | "Qual o formato dos dados?" | `LeadCreate` exige `cnpj` e `legal_name` |
| `services/` | "O que pode e o que acontece?" | duplicidade de CNPJ, criação do card |
| `repositories/` | "Como busco isso no banco?" | busca de empresas por nome/CNPJ |
| `models/` | "Como é a tabela?" | `Company`, `Lead`, `Deal` |

**Schema (Pydantic)** — valida e documenta. `backend/app/schemas/station.py`:
```python
class StationCreate(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    name: str = Field(min_length=2, max_length=200)
    state: str | None = Field(default=None, pattern="^[A-Z]{2}$")  # UF com 2 letras
```
Se o frontend mandar `state: "Paraná"`, a API responde 422 com a explicação, sem
você escrever um `if`.

**Erros de regra** — nos serviços, sempre lance um dos erros de `services/errors.py`:

| Erro | HTTP | Quando |
|---|---|---|
| `NotFoundError` | 404 | não existe (ou não pertence à organização) |
| `ConflictError` | 409 | conflito com dados existentes (CNPJ repetido…) |
| `BusinessRuleError` | 422 | a regra não permite (posto inativo, perfil inválido…) |
| `AuthenticationError` | 401 | login inválido |

## 5. Banco de dados e migrações

Um **modelo** descreve a tabela em Python (`backend/app/models/station.py`):
```python
class Station(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    __tablename__ = "stations"
    __table_args__ = (UniqueConstraint("organization_id", "code", name="uq_stations_org_code"),)

    code: Mapped[str] = mapped_column(String(30), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
```
Os *mixins* dão `id`, `created_at`/`updated_at` e `organization_id` automaticamente.

Uma **migração** é o "passo a passo" para o banco chegar ao formato do modelo. Fluxo:

```powershell
# 1. altere/crie o modelo em app/models/
# 2. gere a migração comparando o modelo com o banco:
.\.venv\Scripts\alembic.exe revision --autogenerate -m "descricao curta" --rev-id 0007
# 3. ABRA o arquivo gerado em alembic/versions/ e revise (o autogenerate não é perfeito:
#    ex.: tipos ENUM precisam de DROP manual no downgrade — veja 0004 e 0006)
# 4. aplique:
.\.venv\Scripts\alembic.exe upgrade head
# 5. teste a volta (importante em produção):
.\.venv\Scripts\alembic.exe downgrade -1
.\.venv\Scripts\alembic.exe upgrade head
```
Regra de ouro: **nunca edite uma migração que já foi aplicada em produção**; crie outra.
A CI roda `alembic check`, que falha se você esquecer de gerar a migração de um modelo alterado.

## 6. Frontend: páginas, componentes e Server Actions

**Uma página** é um arquivo `page.tsx` dentro de uma pasta de `src/app`:

| Arquivo | Endereço |
|---|---|
| `src/app/(app)/empresas/page.tsx` | `/empresas` |
| `src/app/(app)/empresas/[id]/page.tsx` | `/empresas/123…` (`[id]` é variável) |
| `src/app/login/page.tsx` | `/login` |

**Server Component** (padrão): roda no servidor, pode buscar dados direto.
`src/app/(app)/postos/page.tsx`, resumido:
```tsx
export default function StationsPage() {
  return (
    <>
      <PageHeader title="Postos" subtitle="Unidades da rede…" />
      <Suspense fallback={<p>Carregando postos…</p>}>
        <StationsContent />                       {/* parte que depende do usuário */}
      </Suspense>
    </>
  );
}

async function StationsContent() {
  await requireRole(MANAGEMENT_ROLES);           // sem permissão → volta ao painel
  const stations = await authedFetch<Station[]>("/api/v1/stations");
  return /* tabela */;
}
```
Por que o `<Suspense>`? Com o *Cache Components* do Next 16, tudo que lê o cookie do
usuário precisa ficar dentro de um `Suspense`: o "esqueleto" da página aparece na hora e
os dados chegam em seguida.

**Client Component** (`"use client"` no topo): necessário quando há estado e eventos no
navegador (arrastar card, mostrar/ocultar). Ex.: `comercial/kanban-board.tsx`.

**Server Action + formulário** — o padrão usado em todos os formulários:
```tsx
// Client Component
const [state, action, pending] = useActionState(createStation, {});
<form action={action}>
  <input name="code" />
  <button disabled={pending}>{pending ? "Salvando…" : "Criar posto"}</button>
  <FormStatus state={state} />     {/* erro inline ou sucesso + aviso flutuante */}
</form>
```
```ts
// src/app/actions/stations.ts  ("use server")
export async function createStation(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const result = await runApi(() =>
    authedFetch<Station>("/api/v1/stations", { method: "POST", body: JSON.stringify({ … }) }),
  );
  if (!result.ok) return { error: result.error, values };   // values repreenche o formulário
  refresh();                                                 // atualiza a página
  return { ok: `Posto ${result.data.code} criado.` };
}
```

**Criar uma página nova** (ex.: `/ajuda`):
1. Crie `src/app/(app)/ajuda/page.tsx` exportando `export default function …`.
2. Defina `export const metadata = { title: "Ajuda" }` (vira "Ajuda · CaptaFrota" na aba).
3. Se precisar aparecer no menu, adicione em `src/lib/nav.ts` (com os perfis em `roles`)
   e um ícone em `src/app/(app)/nav-links.tsx`.
4. Rode `npm run typecheck` (gera os tipos das rotas) e `npm run lint`.

**Visual**: use as classes de `src/components/ui.module.css` (`ui.card`, `ui.button`,
`ui.table`, `ui.badge`…) e os componentes de `src/components/` (`PageHeader`,
`CardHeader`, `EmptyState`, `ConfirmButton`, `toast`). Cores **sempre** pelas variáveis
de `globals.css` (`var(--accent)`, `var(--cf-highlight)`…), nunca hexadecimal solto.

## 7. Login e permissões

- Perfis existentes: `backend/app/core/permissions.py` (enum `Role` e grupos como
  `COMMERCIAL_ROLES`, `STATION_SUPERVISOR_ROLES`).
- Para **restringir uma rota**, use a dependência:
  ```python
  Manager = Annotated[User, Depends(require_roles(*COMPANY_MANAGER_ROLES))]
  ```
- Para **restringir dados** (não só a rota), filtre no serviço — ex.: `visibility_for` em
  `services/lead.py` decide quais captações cada perfil enxerga.
- Para **esconder no menu**, `frontend/src/lib/nav.ts` (`roles` de cada item) e, na
  página, `requireRole(...)`.
- **Sempre** atualize `tests/test_permissions_matrix.py` quando mudar uma permissão.

**Adicionar um perfil novo** (ex.: "supervisor regional"): incluir no `Role`, criar uma
migração com `ALTER TYPE user_role ADD VALUE` (veja `0005_perfil_chefe_de_escritorio.py`),
decidir em quais grupos entra, espelhar em `frontend/src/lib/roles.ts` e completar a matriz.

## 8. Exemplo completo: adicionar um campo novo

Objetivo: guardar o **segmento** da empresa (transporte, construção…).

1. **Modelo** — `backend/app/models/company.py`:
   ```python
   segment: Mapped[str | None] = mapped_column(String(60))
   ```
2. **Migração**: `alembic revision --autogenerate -m "segmento da empresa" --rev-id 0008`,
   revise e `alembic upgrade head`.
3. **Schemas** — `backend/app/schemas/company.py`: adicione `segment: OptStr = Field(default=None, max_length=60)`
   em `_CompanyFields` e `segment: str | None` em `CompanyRead`.
4. **Teste** — em `tests/test_companies.py`, crie a empresa com `"segment": "Transporte"` e
   confira o retorno. Rode `pytest tests/test_companies.py`.
5. **Tipo no frontend** — `src/lib/types.ts`: `segment: string | null;` em `Company`.
6. **Formulário** — `empresas/company-form.tsx`: um `<input name="segment" …>`; e na action
   `actions/companies.ts`, inclua `"segment"` em `OPTIONAL_FIELDS`.
7. **Verificar**: `npm run typecheck`, `npm test`, abra a tela e salve uma empresa.
8. **CHANGELOG.md**: registre em "Não lançado" como *Nova funcionalidade*.

### 8.1 Atalho para o formulário do comercial: a ficha comercial

O passo a passo acima vale para dados que **o sistema usa** (busca, filtro, relatório). Para as
perguntas do formulário que o comercial preenche sobre cada empresa existe um caminho sem
migração: a **Ficha comercial** (card na página da empresa).

- As respostas ficam numa coluna JSON, `companies.commercial_form`, no formato `{campo: valor}`
  (migração `0007`). A API grava a ficha inteira em `PUT /api/v1/companies/{id}/commercial-form`
  com `{"values": {...}}`: nomes `a-z0-9_`, até 100 campos, textos até 5000 caracteres.
- Os campos são definidos em **um único lugar**: `COMMERCIAL_FORM_FIELDS` em
  `frontend/src/lib/commercial-form.ts`. Enquanto a lista está vazia, o card mostra
  "Formulário em definição".
- Para incluir uma pergunta, adicione um item, por exemplo
  `{ name: "frota_veiculos", label: "Quantos veículos?", type: "number", required: true, section: "Perfil" }`.
  Tipos: `text`, `textarea`, `number`, `date`, `select` (com `options`), `checkbox`, `email`
  e `phone`.
- **Nunca renomeie um `name`** depois que houver respostas: as respostas antigas continuam
  guardadas com o nome antigo e somem da tela.
- O teste `lib/commercial-form.test.ts` ("a definição em uso é válida") pega nomes inválidos,
  nomes repetidos e `select` sem opções. Rode `npm test`.
- Se uma pergunta precisar virar filtro ou relatório, aí sim ela vira uma coluna própria
  (o passo a passo acima).

## 9. Exemplo completo: nova tabela com relacionamento

Objetivo: **tarefas** atribuídas a funcionários do posto (ex.: "visitar a transportadora X").

```python
# backend/app/models/task.py
class Task(UUIDPrimaryKeyMixin, TimestampMixin, TenantMixin, Base):
    __tablename__ = "tasks"
    station_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stations.id"), index=True)
    assignee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    assignee: Mapped[User] = relationship(lazy="raise")   # relacionamento N tarefas → 1 usuário
```
1. Registre em `app/models/__init__.py`; gere e aplique a migração.
2. `schemas/task.py` (`TaskCreate`, `TaskRead`), `services/task.py` (regras: quem cria,
   quem vê — reaproveite `STATION_SUPERVISOR_ROLES`), `api/v1/tasks.py` e inclua o router em
   `api/router.py`.
3. Testes em `tests/test_tasks.py` e linhas novas na matriz de permissões.
4. Frontend: tipo em `lib/types.ts`, action em `app/actions/tasks.ts`, página e item de menu.

`lazy="raise"` nos relacionamentos é proposital: obriga a carregar com `selectinload`
explicitamente e evita centenas de consultas escondidas (o problema "N+1").

## 10. Testes automatizados

| Tipo | Ferramenta | Onde | Comando | Quantidade hoje |
|---|---|---|---|---|
| Unitários e de integração da API | Pytest | `backend/tests/` | `pytest` | 128 |
| Unitários da interface | Vitest + Testing Library | `frontend/src/**/*.test.ts(x)` | `npm test` | 41 |
| Ponta a ponta (navegador real) | Playwright | `frontend/e2e/` | `npm run test:e2e` | 9 |

**Backend** — cada teste recebe um banco vazio (SQLite em memória por padrão; para usar
PostgreSQL defina `CF_TEST_DATABASE_URL`). As *fixtures* de `tests/conftest.py` criam
organização, posto e usuários:
```python
def test_delete_company_with_leads_is_blocked(client, ctx, storage):
    h = ctx["h"]
    client.post("/api/v1/leads", headers=h["fr"], json={"cnpj": CNPJ_A, "legal_name": "Empresa A"})
    r = client.delete(f"/api/v1/companies/{ctx['company']['id']}", headers=h["admin"])
    assert r.status_code == 409
```
Rodar só um arquivo ou um teste: `pytest tests/test_companies.py -k delete`.

**Frontend** — testes de componentes simulam o usuário:
```tsx
await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
expect(action).not.toHaveBeenCalled();     // só age depois de confirmar
```

**E2E** — exigem o sistema rodando e a demonstração carregada:
```powershell
cd frontend
npm run test:e2e
npx playwright show-report        # relatório com prints e "trace" das falhas
```
Os E2E criam dados de teste na Rede Demo (captações "Transportes E2E…", "Contrato E2E…",
usuários `e2e.*`). Antes de uma apresentação, limpe com
`python -m app.cli seed-demo --reset`.

Capturas das telas principais para documentação: `node scripts/screenshots.mjs`
(salva em `docs/telas/`).
Cobrem: login, frentista registrando captação com documento, bloqueios de acesso,
chefe de pista acompanhando o posto, gerente cadastrando equipe, vendedor movendo card,
documentos com versões e o menu no celular.

**Antes de enviar qualquer mudança**: `ruff check .` + `pytest` (backend) e
`npm run lint`, `npm run typecheck`, `npm test` (frontend). A CI repete tudo e ainda roda os E2E.

## 11. Encontrar e corrigir erros

**Onde olhar**
- **Terminal da API** (uvicorn): cada pedido aparece com o código (200, 403, 422, 500). Um
  500 vem com o *traceback* — leia de baixo para cima.
- **Terminal do Next**: erros de renderização e de Server Actions.
- **Navegador → F12 → Console/Network**: erros de JavaScript e as respostas recebidas.
- **http://localhost:8000/docs**: reproduza a chamada isoladamente.

**Códigos HTTP**: 401 não logado · 403 perfil sem permissão · 404 não existe ou é de outra
organização · 409 conflito · 422 dado inválido ou regra · 500 erro no código.

**Erros reais que já aconteceram neste projeto (e a solução)**

| Sintoma | Causa | Correção aplicada |
|---|---|---|
| Página presa carregando após recriar a demo | cookie de sessão com usuário que não existe mais | rota `/sair` limpa o cookie (`src/app/sair/route.ts`) |
| `cached plan must not change result type` nos testes PostgreSQL | psycopg reaproveitava *prepared statements* entre testes que recriam tabelas | `prepare_threshold: None` em `tests/conftest.py` |
| Aviso do Next sobre `new Date()` "while prerendering" | horário atual usado numa parte pré-renderizável | `await connection()` no painel |
| `'function' object is not subscriptable` | método chamado `list` dentro da classe "sombreou" o tipo `list` | renomeado para `list_pipelines` |
| Ordem do histórico aleatória | eventos da mesma transação com o mesmo `now()` do banco | horário gerado em Python com microssegundos |

**Método para qualquer bug**: (1) reproduza; (2) escreva um teste que falha mostrando o
problema; (3) corrija; (4) veja o teste passar; (5) rode a suíte inteira.

## 12. Git: salvando o trabalho

```powershell
git status                    # o que mudou
git add -A                    # prepara tudo
git commit -m "feat: segmento da empresa"
git log --oneline             # histórico
```
Convenção de mensagens: `feat:` (funcionalidade), `fix:` (correção), `docs:`, `test:`,
`refactor:`. Use branches para mudanças grandes (`git switch -c minha-mudanca`) e marque
versões com tags (`git tag -a v0.2.0 -m "…"`), registrando no `CHANGELOG.md`.

## 13. Preparar para produção

**Checklist**
- [ ] `CF_ENVIRONMENT=production` (bloqueia o seed de demonstração).
- [ ] `CF_JWT_SECRET` forte e secreto: `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
- [ ] Banco **gerenciado** (Supabase, Neon, RDS…) com **backup automático diário** e teste de restauração.
- [ ] Documentos em **storage de objetos** (S3/Supabase Storage/GCS) com backup — implementar
      outra classe `FileStorage` em `integrations/storage.py` e escolher por configuração.
- [ ] **HTTPS** e domínio próprio (ex.: `captafrota.example.com`); cookie já vira `secure` em produção.
- [ ] `CF_CORS_ORIGINS` só com o domínio real.
- [ ] Monitoramento de erros (ex.: Sentry) e logs centralizados; alerta se a API cair (`/health`).
- [ ] Criar o cliente real: `python -m app.cli bootstrap --org-name "Rede Exemplo" --org-slug rede-exemplo …`.
- [ ] Limite de tentativas de login e "esqueci minha senha" (ver Backlog no CHANGELOG).

**Opções de hospedagem** (do documento do projeto)
- **Simples e barato para começar**: frontend no **Vercel**, API no **Render** (Docker),
  banco e storage no **Supabase**.
- **Tudo junto**: um servidor (VPS) com `docker compose up -d` usando o
  `docker-compose.yml` do projeto, atrás de um proxy com HTTPS (Caddy/Nginx).

**Publicar uma nova versão**: CI verde → `alembic upgrade head` no banco de produção (antes
de subir a API nova) → publicar API → publicar frontend → conferir `/health` e um login.
