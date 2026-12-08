# Arquitetura do CaptaFrota

Este documento explica **como o sistema é organizado e por quê**. Para aprender a
trabalhar no código passo a passo, veja o [Guia de desenvolvimento](GUIA-DESENVOLVIMENTO.md).
Para usar o sistema, veja o [Guia de uso](GUIA-USO.md).

---

## 1. Visão geral em uma figura

```mermaid
flowchart LR
    U[Navegador<br/>celular ou computador] -->|páginas e formulários| N[Frontend Next.js<br/>porta 3000]
    N -->|JSON + token JWT| A[API FastAPI<br/>porta 8000]
    A -->|SQL via SQLAlchemy| D[(PostgreSQL)]
    A -->|arquivos| S[(Storage de documentos<br/>disco local hoje)]
```

- O **navegador** nunca fala direto com a API: ele conversa com o **Next.js**, que roda
  no servidor e repassa os pedidos à API com o token do usuário.
- A **API** concentra **todas as regras e permissões**. O frontend só esconde botões
  por conveniência; quem decide se uma ação é permitida é sempre a API.
- O **PostgreSQL** guarda os dados; os **arquivos** (PDFs, fotos) ficam no storage, e o
  banco guarda só a referência.

## 2. Estrutura de pastas

```
captafrota/
├── backend/                 API em Python
│   ├── app/
│   │   ├── main.py          cria a aplicação FastAPI e traduz erros de regra em HTTP
│   │   ├── cli.py           comandos: bootstrap (novo cliente) e seed-demo
│   │   ├── api/             CAMADA HTTP — recebe pedidos, valida entrada, chama serviços
│   │   │   ├── deps.py      dependências comuns: banco, usuário logado, perfis, upload
│   │   │   └── v1/          rotas por assunto (auth, users, stations, companies, leads,
│   │   │                    pipelines, analytics)
│   │   ├── schemas/         formatos de entrada/saída (Pydantic) — o "contrato" da API
│   │   ├── services/        REGRAS DE NEGÓCIO — o coração do sistema, sem HTTP
│   │   ├── repositories/    consultas ao banco reaproveitáveis
│   │   ├── models/          tabelas do banco (SQLAlchemy)
│   │   ├── core/            configuração, segurança, CNPJ, perfis, tipos de arquivo
│   │   └── integrations/    serviços externos (storage de arquivos)
│   ├── alembic/versions/    MIGRAÇÕES — histórico de mudanças no banco (0001…0006)
│   └── tests/               testes automatizados (Pytest)
├── frontend/                interface em Next.js + TypeScript
│   ├── src/app/             PÁGINAS (cada pasta é um endereço) e Server Actions
│   │   ├── (app)/           área logada: painel, captações, comercial, empresas…
│   │   ├── login/           tela de login
│   │   └── actions/         Server Actions — funções que os formulários chamam
│   ├── src/components/      peças visuais reutilizáveis (logo, avisos, gráficos…)
│   ├── src/lib/             utilidades: chamada à API, sessão, CNPJ, perfis, tipos
│   ├── public/brand/        marca do CaptaFrota (SVG e PNGs)
│   ├── scripts/             build-brand.mjs gera favicon/ícones a partir do SVG
│   └── e2e/                 testes de ponta a ponta (Playwright)
├── docs/                    esta documentação
├── docker-compose.yml       banco + API + frontend em containers
└── .github/workflows/ci.yml testes automáticos a cada envio ao GitHub
```

### Por que o backend tem camadas?

Cada camada tem **uma responsabilidade**, e as setas só vão "para dentro":

```
api (HTTP) ──► services (regras) ──► repositories (consultas) ──► models (tabelas)
```

- Uma regra como "empresa com captações não pode ser excluída" mora em
  `services/company.py`. Ela vale igual para a API, para o CLI e para os testes.
- Trocar o FastAPI por outro framework, ou o disco local por S3, mexe em **uma**
  camada só.
- O serviço lança erros de domínio (`ConflictError`, `BusinessRuleError`…, em
  `services/errors.py`) e o `main.py` converte em respostas HTTP (409, 422…).

## 3. Banco de dados

```mermaid
erDiagram
    organizations ||--o{ stations : tem
    organizations ||--o{ users : tem
    organizations ||--o{ companies : tem
    stations ||--o{ users : "equipe do posto"
    companies ||--o{ leads : "captações"
    stations ||--o{ leads : origem
    users ||--o{ leads : "registrou"
    leads ||--o{ lead_documents : anexos
    leads ||--|| deals : "vira card"
    pipelines ||--o{ pipeline_stages : etapas
    pipeline_stages ||--o{ deals : "está em"
    deals ||--o{ deal_events : histórico
    companies ||--o{ company_documents : documentos
    company_documents ||--o{ company_document_versions : versões
```

| Tabela | O que guarda |
|---|---|
| `organizations` | Cada cliente do SaaS (hoje: Rede Exemplo e a Rede Demo). |
| `stations` | Postos. Código único por organização. |
| `users` | Usuários, com `role` (perfil) e, para perfis de posto, `station_id`. |
| `companies` | Cadastro central de empresas, **único por CNPJ e organização**. |
| `leads` | Captações: o que foi informado no posto, quem, onde e quando. |
| `lead_documents` | Arquivos enviados junto com a captação. |
| `pipelines` / `pipeline_stages` | Funil comercial e suas etapas ("baias"), por organização. |
| `deals` | Card do kanban (um por captação): etapa atual, responsável, datas. |
| `deal_events` | Histórico do card: criado, movido, atribuído, observações. |
| `company_documents` | Documento da empresa: categoria, título, arquivado ou não. |
| `company_document_versions` | Cada arquivo enviado para um documento (histórico de versões). |

**Princípios:**
- **Empresa, captação e negociação são entidades separadas.** Uma empresa tem várias
  captações; cada captação guarda o que foi informado *naquele momento*.
- **Toda tabela de negócio tem `organization_id`** (`TenantMixin` em `models/base.py`).
- **Nada é apagado sem necessidade.** Postos e usuários são desativados; documentos são
  arquivados; versões antigas ficam guardadas; empresas com captações não são excluídas.

## 4. Regras de negócio principais

| Regra | Onde está |
|---|---|
| CNPJ válido (numérico e **alfanumérico** da Receita) e normalizado | `core/cnpj.py`, `lib/cnpj.ts` |
| Duplicidade: CNPJ existente não cria nova empresa nem altera a ficha | `services/lead.py::_find_or_create_company` |
| Toda captação vira card na etapa de entrada | `services/pipeline.py::create_for_lead` |
| Quem move um card sem dono vira o responsável | `services/pipeline.py::move` |
| Vendedor só assume/libera os próprios cards | `services/pipeline.py::assign` |
| Etapa de entrada é única e sempre "em andamento"; etapa com cards não é excluída | `services/pipeline.py::PipelineService` |
| Gerente de posto cadastra só a equipe do próprio posto | `services/user.py` |
| Ninguém se desativa nem troca o próprio perfil | `services/user.py::update` |
| Empresa com captações não pode ser excluída | `services/company.py::delete` |
| Substituir documento cria nova versão; arquivar não apaga | `services/company_document.py` |
| Upload: até 10 MB, tipo pelo conteúdo, nome sem caminho | `services/uploads.py` |

## 5. Perfis e permissões

| Área | Admin | Ger. comercial | Vendedor | Ger. posto | Chefe escritório | Chefe pista | Frentista |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Registrar captação | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Ver captações | todas | todas | todas | do posto | do posto | do posto | as próprias |
| Painel do posto / indicadores do posto | — | — | — | ✔ | ✔ | ✔ | — |
| Painel pessoal | — | — | — | — | — | — | ✔ |
| Caixa de entrada (kanban) | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| Empresas e documentos | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| Excluir empresa / arquivar documento | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| Indicadores da rede | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| Usuários | todos | ✘ | ✘ | equipe do posto | ✘ | ✘ | ✘ |
| Postos e etapas do funil | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ | ✘ |

- As constantes ficam em `backend/app/core/permissions.py` (e espelhadas em
  `frontend/src/lib/roles.ts` só para montar menus).
- O teste `backend/tests/test_permissions_matrix.py` confere **esta tabela inteira** a cada
  execução: se alguém mudar uma permissão sem querer, o teste falha.

## 6. Login e sessão

```mermaid
sequenceDiagram
    participant B as Navegador
    participant N as Next.js (servidor)
    participant A as API
    B->>N: envia e-mail e senha (Server Action "login")
    N->>A: POST /api/v1/auth/login
    A-->>N: token JWT (válido por 8 h)
    N-->>B: grava cookie httpOnly "cf_session" e redireciona
    B->>N: abre /comercial (cookie vai junto)
    N->>A: GET /api/v1/board com "Authorization: Bearer <token>"
    A-->>N: dados (se o perfil puder)
    N-->>B: página pronta
```

- **Senha**: guardada com hash **argon2** (nunca em texto). `core/security.py`.
- **Token**: JWT assinado com `CF_JWT_SECRET`, contém o id do usuário e da organização.
- **Cookie httpOnly**: o JavaScript da página não consegue ler o token (protege contra
  roubo por scripts maliciosos).
- A cada pedido a API **recarrega o usuário do banco**: desativou, perdeu o acesso na hora.
- `src/proxy.ts` só faz uma checagem rápida ("tem cookie?"); a verificação real é na API.

## 7. Documentos: onde ficam e como são protegidos

**Onde ficam:** os arquivos ficam no storage configurado em `CF_UPLOAD_DIR` (padrão:
`backend/uploads/`), organizados por organização: `uploads/<id-da-organização>/<nome-gerado>.pdf`.
O banco guarda apenas os metadados (nome original, tipo, tamanho, quem enviou, quando) e a
chave do arquivo. Em produção a ideia é trocar o disco por um storage de objetos (S3,
Supabase Storage, GCS): basta outra implementação de `FileStorage` em
`integrations/storage.py`, sem mexer nas regras.

**Como o acesso é controlado (camadas de proteção):**

1. **Sem endereço público.** Os arquivos não ficam numa pasta acessível pela web. O
   único caminho é a API, que exige login.
2. **Perfil.** Documentos de empresas: só a área comercial (`COMMERCIAL_ROLES`);
   arquivar/restaurar só gestores. Documentos de captações: só quem pode ver a captação.
3. **Organização + empresa.** Toda busca filtra por `organization_id` do usuário **e** pela
   empresa do endereço. Um documento da empresa A pedido pelo endereço da empresa B não
   é encontrado (404), e um usuário de outra organização não enxerga nada. Há testes
   específicos para isso (`tests/test_company_documents.py`).
4. **Arquivo validado pelo conteúdo.** O tipo é descoberto pelos primeiros bytes (PDF, JPG,
   PNG, WEBP). Um executável renomeado para `.pdf` é recusado.
5. **Nome gerado pelo servidor.** O nome enviado (`../../x.pdf`) é só exibido; no disco o
   arquivo recebe um nome aleatório, e `path_for` impede sair da pasta de uploads.
6. **Download seguro.** A resposta vai como anexo (`Content-Disposition: attachment`), com
   `X-Content-Type-Options: nosniff` e sem cache. O Next repassa em streaming (`lib/download.ts`).
7. **Limites.** 10 MB por arquivo; 10 documentos por captação; 100 por empresa.

**Versões:** "Nova versão" cria `company_document_versions` com número sequencial; a mais
recente é a atual e todas continuam baixáveis. Arquivar marca `archived_at` (nada é apagado).
Só a exclusão de uma empresa sem captações remove arquivos de verdade.

## 8. Multi-tenancy (preparado para SaaS)

- Uma única aplicação e um único banco atendem várias organizações; cada linha tem
  `organization_id`, e a organização vem **sempre do token**, nunca do que o navegador envia.
- `services/organization.py::provision_organization` cria um cliente completo
  (organização + admin + funil padrão). É usado pelo CLI e será usado pelo cadastro self-service.
- Próximo reforço planejado: Row-Level Security do PostgreSQL como segunda camada.

## 9. Frontend: como as telas são montadas

- **App Router do Next.js 16**: cada pasta em `src/app` é um endereço. `(app)` é um grupo
  de rotas (os parênteses não aparecem no endereço) com o layout da área logada.
- **Server Components** (padrão): buscam dados no servidor com `authedFetch` e já entregam
  HTML pronto. **Client Components** (`"use client"`): só onde há interação (kanban, formulários).
- **Server Actions** (`src/app/actions/*.ts`): funções chamadas pelos formulários que rodam
  no servidor, chamam a API e devolvem `{ ok }` ou `{ error }`.
- **Cache Components** ligado: partes que dependem do usuário ficam dentro de `<Suspense>`.
- **Estilo**: CSS Modules + variáveis globais da marca em `src/app/globals.css`.
- **Feedback**: `FormStatus` (mensagem no formulário + aviso flutuante), `Toaster`,
  `ConfirmButton` (confirmação de ações sensíveis), `loading.tsx`, `error.tsx`, `not-found.tsx`.
