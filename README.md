# CaptaFrota

[![CI](https://github.com/VictorHcss/captafrota/actions/workflows/ci.yml/badge.svg)](https://github.com/VictorHcss/captafrota/actions/workflows/ci.yml)

Sistema web para registrar indicações de clientes feitas em postos de combustível e acompanhar
cada uma até o fechamento pela equipe comercial.

> **Projeto de portfólio, com finalidade exclusivamente acadêmica.** Não é um produto oficial
> nem comercial, e não tem vínculo com nenhuma empresa. A marca, as empresas, as pessoas, os
> CNPJs e os documentos da demonstração são fictícios.

![Caixa de entrada comercial em kanban](docs/telas/03-caixa-de-entrada.png)

## Por que criei este projeto

Observei um problema na área comercial: as indicações de clientes nascem nos postos, mas quem
negocia é outra equipe. Sem um lugar único para isso, é difícil saber se a empresa já tem
cadastro, quem está cuidando dela e o que aconteceu com cada indicação.

Criei o CaptaFrota para estudar esse problema e propor uma solução completa, do banco de dados
à interface.

| Problema | Como o sistema resolve |
|---|---|
| A mesma empresa indicada mais de uma vez | Verifica o CNPJ na hora e mantém um cadastro único por empresa |
| Indicação sem dono | Toda indicação vira um card na caixa de entrada do comercial |
| O posto não sabe o que aconteceu | Cada indicação mostra a etapa atual e o vendedor responsável |
| Documentos espalhados | Arquivos por categoria, com versões e aviso do que está faltando |
| Falta de números | Conversão, funil, tempo de atendimento e ranking por posto e por pessoa |

## O que ele faz

- **Indicação pelo celular**, com verificação de CNPJ, inclusive no formato alfanumérico.
- **Kanban comercial** com etapas configuráveis, responsável e histórico de cada card.
- **Sete perfis de acesso**, do frentista ao administrador; cada um vê só o que lhe cabe.
- **Documentos** com categorias e versões; o tipo do arquivo é conferido pelo conteúdo.
- **Indicadores** por período e por posto.
- **Várias organizações** no mesmo sistema, com os dados isolados entre si.

| Indicadores | No celular |
|---|---|
| <img src="docs/telas/05-indicadores.png" alt="Tela de indicadores" width="520"> | <img src="docs/telas/10-celular-painel-frentista.png" alt="Painel do frentista no celular" width="220"> |

## Tecnologias

| Camada | Ferramentas |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic |
| Frontend | Next.js 16, React 19, TypeScript, CSS Modules |
| Banco | PostgreSQL 16 |
| Segurança | Argon2 para senhas, JWT em cookie `httpOnly`, permissões validadas no backend |
| Qualidade | Pytest, Vitest, Playwright, Ruff, ESLint, GitHub Actions |
| Infraestrutura | Docker Compose |

```
captafrota/
├── backend/     API: rotas → serviços → repositórios → modelos
├── frontend/    telas, Server Actions e testes E2E
├── docs/        documentação e capturas de tela
└── scripts/     npm run dev (sobe tudo com um comando)
```

## Rodando localmente

Pré-requisitos: Python 3.12+, Node 22+ e Docker. Depois da primeira instalação, um comando na
pasta raiz sobe banco, migrações, backend e frontend em http://localhost:3000:

```powershell
npm run dev
```

<details>
<summary><strong>Primeira instalação</strong></summary>

**1. Banco**

```powershell
docker compose up -d db
```

**2. Backend** (http://localhost:8000, docs em `/docs`)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
Copy-Item .env.example .env
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.cli bootstrap --org-name "Rede Exemplo" --org-slug rede-exemplo --admin-email admin@rede-exemplo.example.com --admin-name "Administrador"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

O `bootstrap` usa a senha de `CF_BOOTSTRAP_PASSWORD` (do `.env`) ou pergunta no terminal.

**3. Frontend** (http://localhost:3000)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

**4. Dados de demonstração**

```powershell
cd backend
$env:CF_DEMO_PASSWORD = "demo-cf-2026"
.\.venv\Scripts\python.exe -m app.cli seed-demo --reset
```

Cria a organização **"Rede Demo"**: 8 postos com gerente e equipe,
gerente comercial, 3 vendedores, ~200 empresas e 240 captações nos últimos ~7 meses, com
cards em todas as etapas, observações, documentos de exemplo e algumas captações recentes
esperando atendimento. Login do admin: `admin@rede-demo.example.com`. Todos os usuários usam
a senha de `CF_DEMO_PASSWORD` e aparecem na tela *Usuários*. É determinístico, isolado
das outras organizações e se recusa a rodar com `CF_ENVIRONMENT=production`; `--reset`
apaga e recria a demonstração.

**Tudo via Docker:** `docker compose up --build`. Se as portas 5432/8000/3000 estiverem
ocupadas, use `DB_PORT`, `BACKEND_PORT` e `FRONTEND_PORT`.

</details>

As senhas em `.env.example` servem só para desenvolvimento local. Não as use em um servidor.

## Testes

| Onde | Comando |
|---|---|
| Backend | `pytest` e `ruff check .` |
| Frontend | `npm test`, `npm run lint`, `npm run typecheck` |
| Ponta a ponta, em navegador real | `npm run test:e2e` (com o sistema rodando e a demonstração carregada) |

O GitHub Actions roda tudo a cada push, com o backend testado em PostgreSQL.

## Documentação

- [Arquitetura](docs/ARQUITETURA.md)
- [Regras de negócio e API](docs/REGRAS-E-API.md)
- [Guia de desenvolvimento](docs/GUIA-DESENVOLVIMENTO.md)
- [Guia de uso por perfil](docs/GUIA-USO.md)
- [Usuários de teste](docs/USUARIOS-DE-TESTE.md)
- [Changelog](CHANGELOG.md)

## Autor

Idealizado e criado por [Victor](https://github.com/VictorHcss).
