Módulo documentado em [docs/modulos/identidade.md](../../../../docs/modulos/identidade.md).

## Demonstração local do servidor

Com o Postgres de desenvolvimento iniciado, escolha `MIND_ISSUE=6` e
defina no ambiente `BETTER_AUTH_SECRET` (pelo menos 32 caracteres) e
`MIND_DEMO_SENHA_ALUNO`, `MIND_DEMO_SENHA_ADMIN` e
`MIND_DEMO_SENHA_PLATAFORMA` (valores fictícios distintos). Depois rode:

```sh
bun run db:local:reset
bun run db:local:seed-identidade
bun run alchemy dev --stage dev_issue_6
```

Entre em `/rpc/identidade/entrar` como
`marina.duarte@lumenenergia.com.br`, `admin@lumenenergia.com.br` ou
`plataforma@mind.example`. Preserve o cookie retornado para as rotas
autenticadas. O runtime Workerd atual limita o PBKDF2 nativo a 100.000
iterações; por isso o hash usa esse teto da plataforma, e não as 210.000
iterações originalmente pretendidas. Uma conferência local pelo oRPC/Bun com
as mesmas funções de hash não prova que o login hospedado foi destravado.

A família pública de gestão de chaves é `identidade.chavesApi`. O mock
implementa sua listagem, criação e revogação e devolve o segredo só no
momento da emissão. O servidor ainda não monta essas rotas: o contrato
exige prefixo público não nulo e a configuração atual de Better Auth não
armazena os caracteres iniciais nem configura prefixo. As operações
existentes de emissão, listagem e revogação no serviço de Identidade
continuam internas, sem expor o roteador nativo do Better Auth.
A verificação de chave existente preserva o algoritmo e projeta o ID
público, empresa e escopos para as rotas de domínio; cada rota decide
qual escopo exige. A listagem de membros da empresa está no mock e ainda
não tem rota real neste PR.

`rotaAutenticada` resolve papéis efetivos da sessão, inclusive quando
o modo aluno está ativado.

A confirmação de exclusão do titular chama `/rpc/identidade/removerTitular`,
com `{ pedidoId }`, pela sessão efetiva da plataforma. O resolvedor de
Privacidade deve confirmar que o pedido autoriza a execução; sem ele a rota
nega a operação. O contrato HTTP nunca aceita o ID do usuário como alvo. É uma única exclusão
global: conta, credenciais, sessões e vínculos de todas as empresas perdem
validade no mesmo commit. O outbox registra um `usuario.removido` por empresa
afetada, com apenas o ID opaco do titular no payload, para que cada empresa
receba a cascata no seu contexto. Repetir a execução para o mesmo ID não
cria outro fato. O seed vincula Marina a duas empresas para a demonstração.

## Nome para certificado por identidade de serviço

`criarLeituraNomeCertificado(url)` e `operacoes.nomeParaCertificado` são a
porta interna que só a composição do Worker chama, com
`ContextoServicoCertificado` do contrato (ator `eventos-ao-vivo` +
`recebimentoId`, alvo empresa/aluno separados). Não há rota pública HTTP nem
sessão fabricada; a rota autenticada `nomeParaSelo` continua sendo só o nome
do próprio aluno da sessão. A resposta é `NomeCertificado`:
`confirmado` com o nome ou `sem_vinculo`.

A leitura usa a projeção `identidade_nome_certificado`
(`empresa_id`, `usuario_id`, `nome`), porque policy de linha em
`identidade_usuario` não limita colunas de perfil. No contexto transacional
de serviço o ator vai em `app.escopo`
(`identidade-servico:eventos-ao-vivo`) e o alvo em configurações dedicadas
e separadas (`app.identidade_servico_empresa_id` e
`app.identidade_servico_usuario_id`, valores exatos sem concatenação — IDs
aceitam `:` e codificar o par numa string colidiria pares distintos) —
sem `app.empresa_id`, `app.usuario_id` nem flag de credenciais — então
usuário, conta, sessão, verificação, membro e chave de API ficam
inacessíveis e a projeção só expõe a linha do alvo. `transacaoIdentidade`
exige contexto tipado discriminado; só contextos do Better Auth recebem a
flag ampla de credenciais.

Ciclo do dado: quem cria vínculo de aluno (`cadastrarAluno`, seed) grava a
projeção na mesma transação; admin não tem projeção. Remover usuário ou
vínculo apaga a projeção por FK composta em cascata. Não há operação de
alterar nome, banir/desbanir ou remover vínculo isolado hoje; quando
existirem, devem manter a projeção na mesma transação do dono, por empresa
do titular (atualizar nome em todas, apagar ao banir, recriar ao desbanir a
partir de `identidade_usuario.nome` e dos vínculos vigentes), definindo
`app.usuario_id` como o titular e `app.empresa_id` por vínculo: a policy de
leitura do dono só expõe a projeção do próprio titular naquela empresa, e é
ela que torna a linha visível para o `WHERE` do `UPDATE`/`DELETE`. A integração
ao consumidor de presença é do branch de integração com o #34.
