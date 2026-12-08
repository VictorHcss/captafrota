# Guia de uso do CaptaFrota

Guia rápido para cada perfil. Pode ser impresso ou enviado à equipe.
Acesso: o endereço do sistema no navegador (no celular, use **"Adicionar à tela inicial"**
para abrir como um aplicativo, com o ícone do CaptaFrota).

> **Trocar a própria senha:** clique no seu nome, no rodapé do menu → **Minha conta** →
> informe a senha atual e a nova (mínimo 8 caracteres). Vale para todos os perfis,
> inclusive o administrador.
>
> **Esqueceu a senha?** Peça ao gerente do seu posto (equipe do posto) ou ao administrador,
> que define uma senha provisória; depois troque-a em **Minha conta**.
>
> **Usuários para testar o sistema:** veja [Usuários de teste](USUARIOS-DE-TESTE.md).

---

## Frentista

**Seu objetivo:** indicar empresas que abastecem no posto e acompanhar cada indicação.

1. No **Painel**, toque em **"Registrar nova captação"**. Abre o formulário **Nova indicação
   de cliente**, dividido em blocos:
   - **Identificação do cliente**: *tipo de indicação* (Qualificada / Não qualificada,
     obrigatório), **CNPJ**, razão social, nome fantasia e o *responsável pela frota*.
     Ao digitar o CNPJ, o sistema avisa na hora:
     - 🟢 *Empresa nova — irá para o comercial*;
     - 🔵 *Empresa já cadastrada — será registrada no histórico* (pode registrar mesmo assim).
   - **Contato**: telefone principal e secundário.
   - **Qualificação comercial**: se o cliente *passa frequentemente pela rodovia*, o *grau de
     interesse* (Baixo / Médio / Alto) e observações.
   - **Origem da indicação**: o posto e o funcionário responsável já vêm preenchidos.
   - **Documentação**: *contrato social* (ou última alteração) e as *2 cópias do CRLV do
     cavalo*, em PDF ou foto. **Não é obrigatório na hora**: o que faltar fica marcado como
     *documentação pendente* e pode ser anexado depois, na própria indicação.
   - **Encaminhamento**: quem define o vendedor responsável e o andamento é o comercial.
2. Toque em **"Registrar indicação"**. Pronto: aparece a confirmação.
3. Em **Painel** ou **Captações**, acompanhe a **situação no comercial** de cada indicação
   (Em análise, Em negociação, Convertida…).

Você vê as indicações que você registrou e as que um supervisor registrou em seu nome.

## Chefe de pista e chefe de escritório

Tudo o que o frentista faz, mais:
- **Registrar em nome de alguém da equipe**: no formulário, em *Funcionário responsável pela
  indicação*, escolha quem trouxe o cliente (ex.: o frentista). A indicação conta para ele no
  ranking, e o sistema guarda também quem registrou.
- **Painel do posto**: captações do posto nos últimos 30 dias, empresas novas, quantas
  viraram clientes e quantas estão no comercial.
- **Ranking da equipe**: quanto cada frentista (e chefe de pista) captou — use para
  incentivar quem ainda não indicou.
- **Captações**: todas as do seu posto, com filtros e a situação de cada uma.

Quem cadastra ou altera pessoas é o gerente do posto.

## Gerente de posto

Tudo o que os chefes fazem, mais **"Minha equipe"**:
- **Cadastrar** chefe de escritório, chefe de pista e frentista (sempre no seu posto).
- **Editar** nome e perfil, **redefinir senha** e **desativar** quem saiu (o histórico de
  captações da pessoa é mantido).

O gerente de posto **não** acessa os dados das empresas nem a caixa de entrada comercial:
isso é da área comercial.

## Vendedor

**Caixa de entrada** (kanban) — onde chegam todas as captações:
1. Clique num card para ver **empresa, posto, quem captou, data e hora, documentos e histórico**.
2. **Assumir**: o card passa a ser seu (ou ao mover um card sem dono, você vira o responsável).
3. **Mover**: arraste o card para outra coluna, ou use **"Mover para"** no painel do card
   (com um motivo opcional, ex.: "já é cliente desde 2024"). Cards com o selo
   **"Empresa já cadastrada"** costumam ir para **"Já tem cadastro"**.
4. **Observações**: registre contatos e combinados — tudo fica no histórico.
5. Filtros: **Meus cards**, **Sem responsável**, por posto e busca por nome/CNPJ.

**Empresas**: consulte e edite a ficha (dados, contato, endereço), preencha a **Ficha comercial**
(o formulário do comercial; enquanto o modelo está em definição, o card mostra um aviso) e
os **documentos**:
- **Enviar documento** escolhendo a categoria (cartão CNPJ, contrato social…).
- **Nova versão**: substitui o arquivo e guarda o anterior no **Histórico**.
- **Baixar** qualquer versão.

## Gerente comercial

Tudo o que o vendedor faz, mais:
- **Distribuir cards** para qualquer vendedor (campo *Responsável* no card).
- **Indicadores**: captações por período e posto, funil, taxa de conversão, desempenho de
  cada vendedor, tempo até o primeiro atendimento e até o fechamento.
- **Arquivar/restaurar documentos** e **excluir empresas** cadastradas por engano (só é
  possível se a empresa não tiver captações).

## Administrador

Tudo acima, mais:
- **Postos**: cadastrar, desativar e reativar.
- **Usuários**: cadastrar gerentes de posto, gerente comercial e vendedores (os gerentes de
  posto cadastram a própria equipe).
- **Etapas do funil**: criar, renomear, mudar cor e ordem das colunas do kanban, definir o
  tipo de cada uma (*em andamento*, *ganha* = cliente, *perdida*) e qual recebe as captações.

---

## Manutenção básica (para quem administra o sistema)

| Tarefa | Como |
|---|---|
| Ver se o sistema está no ar | abrir `…/health` da API (responde `{"status":"ok"}`) |
| Recriar a demonstração | `python -m app.cli seed-demo --reset` (só em demonstração) |
| Criar um novo cliente (SaaS) | `python -m app.cli bootstrap --org-name … --org-slug … --admin-email … --admin-name …` |
| Atualizar o banco após nova versão | `alembic upgrade head` |
| Rodar os testes | ver [Guia de desenvolvimento, §10](GUIA-DESENVOLVIMENTO.md#10-testes-automatizados) |
| Registrar um pedido de melhoria | `CHANGELOG.md` → seção *Não lançado* ou *Backlog*, classificado por tipo |
