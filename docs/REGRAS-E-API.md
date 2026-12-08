# Regras de negócio e API

Referência técnica do CaptaFrota. Visão geral no [README](../README.md).

## API atual

| Método | Rota | Acesso |
|---|---|---|
| POST | `/api/v1/auth/login` | público |
| GET | `/api/v1/auth/me` | autenticado |
| GET | `/api/v1/stations`, `/api/v1/stations/{id}` | autenticado (própria organização) |
| POST / PATCH | `/api/v1/stations`, `/api/v1/stations/{id}` | admin |
| GET / POST | `/api/v1/users` | admin |
| GET / PATCH | `/api/v1/users/{id}` | admin |
| GET | `/api/v1/companies?q=&limit=&offset=` | comercial (admin, gerente comercial, vendedor) |
| GET | `/api/v1/companies/lookup?cnpj=` | comercial — base da verificação de duplicidade |
| GET / PATCH | `/api/v1/companies/{id}` | comercial |
| POST | `/api/v1/companies` | comercial |
| GET | `/api/v1/leads/check-cnpj?cnpj=` | autenticado — só informa se é válido e se já existe |
| GET | `/api/v1/leads?outcome=&station_id=&company_id=&q=` | autenticado, filtrado por perfil |
| GET | `/api/v1/leads/stats?days=30` | autenticado, filtrado por perfil |
| POST | `/api/v1/leads` | autenticado |
| GET | `/api/v1/leads/{id}` | quem pode ver a captação |
| POST / GET | `/api/v1/leads/{id}/documents[/{doc_id}]` | quem pode ver a captação |

## Decisões da fundação

- **Multi-tenancy:** banco compartilhado com `organization_id` em toda entidade de negócio
  (`TenantMixin`). A organização vem sempre do usuário autenticado, nunca do cliente, e os
  repositórios filtram por ela. RLS no PostgreSQL pode entrar depois como segunda camada.
- **Perfis:** enum `user_role` na tabela `users` (7 perfis) em vez de
  uma tabela `roles`, para evitar complexidade prematura. Perfis de posto (gerente de posto,
  chefe de pista, frentista) exigem `station_id`; os demais não podem ter.
- **E-mail único global:** o login não precisa pedir a organização.
- **Sessão no frontend:** o JWT da API fica em cookie `httpOnly` definido por Server Action;
  o navegador nunca acessa o token. `proxy.ts` só faz a checagem otimista; a validação real
  é feita em `getCurrentUser()` (chamando `/auth/me`) e no backend.
- **Senhas:** argon2 (`argon2-cffi`). JWT HS256 com expiração de 8h.
- **Desativação, não exclusão:** postos e usuários são desativados (preservam histórico).
  Usuário desativado perde o acesso imediatamente, mesmo com token válido. O admin não
  pode desativar nem trocar o próprio perfil. Código do posto não é editável.
- **CNPJ:** guardado normalizado (14 caracteres, maiúsculas, sem pontuação) e único por
  organização. Aceita o formato alfanumérico da Receita (vigente desde jul/2026): 12
  posições `[0-9A-Z]` + 2 DVs numéricos, calculados com valor ASCII − 48. A mesma regra
  está em `backend/app/core/cnpj.py` e `frontend/src/lib/cnpj.ts`. O CNPJ não é editável.
- **Empresas restritas à área comercial** (dados de contato — LGPD).

## Regras de captação

- **Fluxo de duplicidade:** ao registrar, o CNPJ é procurado no cadastro central.
  - *Empresa nova* → o cadastro da empresa é criado com os dados informados e a captação
    fica marcada como `nova_empresa` (é o que irá para a caixa de entrada comercial).
  - *Empresa já cadastrada* → nenhum cadastro novo; a captação é guardada como
    `empresa_existente` no histórico da empresa, **sem alterar a ficha** existente.
  - Cada captação guarda o que foi informado no momento (snapshot), posto, autor e data.
- **Quem registra:** qualquer perfil. Perfis de posto registram sempre pelo próprio posto;
  admin/comercial escolhem o posto de origem. Posto inativo não recebe captações.
- **Quem vê:** comercial e admin veem todas; gerente e chefes do posto veem as do seu
  posto; o frentista vê as que registrou e as registradas em nome dele. O formulário avisa, antes do envio, se a empresa
  já existe (sem expor os dados dela).
- **Documentos:** PDF, JPG, PNG ou WEBP, até 10 MB cada e 10 por captação. O tipo é conferido
  pelo conteúdo do arquivo, não pelo nome. Guardados em disco (`CF_UPLOAD_DIR`) com nome
  gerado pelo servidor; o download passa pelo Next e respeita as regras de visibilidade.
  Em produção, trocar `LocalFileStorage` por um storage de objetos (S3/GCS).

## Caixa de entrada comercial (kanban)

- **Toda captação vira um card** na etapa de *entrada* do funil padrão da organização. Cards de
  empresas que já estavam no cadastro chegam com o selo "Empresa já cadastrada" — o vendedor
  decide (ex.: arrastar para "Já tem cadastro").
- **Etapas ("baias") por organização**, configuradas pelo admin em `/configuracoes/funil`:
  nome, cor, ordem, tipo (*em andamento*, *ganha* = conversão, *perdida*) e qual é a entrada.
  Etapa com cards não pode ser excluída; a entrada é sempre *em andamento*.
  Funil padrão: Novas captações → Em análise → Em negociação → Convertida / Já tem cadastro /
  Empresa desistiu.
- **Card**: arrastar entre colunas (ou "Mover para" no painel, que funciona no celular), com
  motivo opcional. Ao clicar, o painel mostra empresa, posto, quem captou, data/hora,
  documentos, observações e o histórico completo (`deal_events`).
- **Responsável**: quem move um card sem dono passa a ser o responsável. Vendedor assume ou
  libera os próprios cards; gerente comercial e admin distribuem para qualquer pessoa do
  comercial. Filtros: Todos / Meus cards / Sem responsável, posto e busca.
- **Posto acompanha**: na tela da captação, frentista/gerente de posto veem a etapa atual e o
  responsável.

## Hierarquia de usuários

| Perfil | Cadastrado por | Vê |
|---|---|---|
| Administrador | provisionamento do cliente | tudo; cadastra postos, gerentes de posto, comercial e etapas |
| Gerente comercial / Vendedor | admin | caixa de entrada, empresas, captações; gerente comercial também os indicadores |
| Gerente de posto | admin | **só o próprio posto**: painel, captações do posto e "Minha equipe". Sem empresas, caixa de entrada ou dados de vendedores |
| Chefe de escritório / Chefe de pista / Frentista | admin ou o gerente do posto | registra captações; os chefes acompanham o posto e o frentista, as próprias |

O gerente de posto cadastra e edita apenas chefe de escritório, chefe de pista e frentista,
sempre no próprio posto; não altera outros gerentes, outros postos nem o próprio perfil.

## Indicadores 

`GET /api/v1/analytics?days=&station_id=` — rede toda para admin/gerente comercial; para o
gerente de posto, sempre o próprio posto e sem a parte de vendedores. Inclui: captações
(com tendência vs período anterior), empresas novas × já cadastradas por dia, funil por
etapa e taxa de conversão (ganhas ÷ finalizadas), ranking de postos e de quem capta,
desempenho por vendedor, tempo médio até o 1º atendimento e até o fechamento.
Os gráficos usam uma paleta validada para daltonismo nos temas claro e escuro, com tooltip e
"ver como tabela".
