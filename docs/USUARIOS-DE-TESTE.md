# Usuários de teste

Todos os usuários abaixo são **fictícios** e existem só no ambiente local/de demonstração.
As senhas **não ficam neste arquivo**: estão em `backend/.env.example` (copie para
`backend/.env`).

| Organização | Senha | Como criar/recriar |
|---|---|---|
| **Rede Demo** (`rede-demo`) — 8 postos, ~250 empresas, 240 captações | a mesma para todos: `CF_DEMO_PASSWORD` | `python -m app.cli seed-demo --reset` |

> A lista da Rede Demo é gerada de forma determinística: depois de um `seed-demo --reset`
> os nomes e e-mails continuam os mesmos. Se você trocar a senha de alguém pela tela
> **Minha conta**, o `--reset` devolve a senha padrão.

## Rede Demo — equipe comercial e administração

| Perfil | Nome | E-mail | O que vê |
|---|---|---|---|
| Administrador | Administrador Demo | admin@rede-demo.example.com | Tudo: postos, usuários, funil, indicadores |
| Gerente comercial | Helena Comercial | helena.comercial@rede-demo.example.com | Caixa de entrada, empresas, indicadores |
| Vendedor | Heitor Almeida | heitor.almeida@rede-demo.example.com | Caixa de entrada, captações, empresas |
| Vendedor | Olívia Fernandes | olivia.fernandes@rede-demo.example.com | idem |
| Vendedor | Samuel Martins | samuel.martins@rede-demo.example.com | idem |

## Rede Demo — postos

Gerente de posto e chefes veem as captações **do próprio posto**; o frentista vê só
**as que ele mesmo registrou**. O gerente de posto também cadastra a própria equipe
(menu **Minha equipe**).

| Posto | Gerente de posto | Chefe de escritório | Chefe de pista | Frentistas |
|---|---|---|---|---|
| D01 Posto Avenida | gabriela.freitas@ | carla.almeida@ | vanessa.cardoso@ | nicolas.martins@, sabrina.araujo@ |
| D02 Posto Rodovia Norte | bruno.correia@ | — | mariana.mendes@ | giovana.martins@, juliana.castro@, karina.mendes@, samuel.almeida@ |
| D03 Posto Portal Sul | igor.pereira@ | andre.dias@ | samuel.fernandes@ | beatriz.ribeiro@, debora.dias@ |
| D04 Posto Trevo | renata.barbosa@ | debora.cardoso@ | leandro.correia@ | caio.castro@, eduarda.barbosa@, olivia.oliveira@, tatiane.batista@ |
| D05 Posto Litoral | felipe.martins@ | caio.gomes@ | gabriela.santos@ | beatriz.lima@, eduarda.araujo@, samuel.mendes@ |
| D06 Posto Serra | karina.correia@ | samuel.batista@ | paulo.gomes@ | olivia.barbosa@, olivia.freitas@, yasmin.barbosa@, yasmin.santos@ |
| D07 Posto Bandeirantes | samuel.cardoso@ | — | nicolas.castro@ | leandro.fernandes@, nicolas.batista@, rafael.santos@ |
| D08 Posto Anhanguera | renata.fernandes@ | renata.pinto@ | paulo.pinto@ | felipe.barbosa@, fabio.ribeiro@, igor.castro@, sabrina.rocha@ |

Todos os e-mails da tabela terminam em `@rede-demo.example.com`
(ex.: `gabriela.freitas@rede-demo.example.com`).

**Sugestão de roteiro de teste:** entre como `gabriela.freitas@…` (gerente do D01), registre
uma captação; saia e entre como `heitor.almeida@…` (vendedor) — o card aparece na
**Caixa de entrada**; mova-o de etapa; volte como gerente e veja o status atualizado.

## Testes automáticos (E2E)

Os testes Playwright criam usuários `e2e.*@rede-demo.example.com` e captações extras.
Depois de rodá-los, limpe com `python -m app.cli seed-demo --reset`.
