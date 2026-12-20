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

O nome confirmado vive na coluna anulável `nome_certificado` do próprio
vínculo (`identidade_membro`), só para aluno (admin fica nulo), porque
policy de linha em `identidade_usuario` não limita colunas de perfil e
uma tabela de projeção exigiria policies de escrita fora da exceção
aprovada. A única policy nova é a leitura estreita de serviço em
`identidade_membro` (papel aluno, nome não-nulo, escopo exato do alvo):
no contexto transacional de serviço só `app.escopo` é definido, com o
alvo codificado por comprimento —
`identidade-servico:eventos-ao-vivo:<n>:<empresaId>:<usuarioId>`, onde
`<n>` é o número de caracteres (pontos de código) de `empresaId`, a
mesma contagem de `length()` no PostgreSQL — então pares com `:` nos
IDs não colidem e nenhuma variável transacional nova existe. Sem
`app.empresa_id`, `app.usuario_id` nem flag de credenciais, usuário,
conta, sessão, verificação, empresa, convite e chave de API ficam
inacessíveis no serviço; a única linha alcançável é a do vínculo alvo
(IDs já conhecidos pelo chamador, papel, data e nome), e a aplicação
seleciona só o nome. `transacaoIdentidade` exige contexto tipado
discriminado; só contextos do Better Auth recebem a flag ampla de
credenciais. No Better Auth o campo do membro é declarado com
`input: false` e `returned: false`: nunca é entrada nem saída dele.

Ciclo do dado: quem cria vínculo de aluno (`cadastrarAluno`, seed)
grava `nome_certificado` na mesma transação e com o mesmo nome de
entrada que cria o usuário, pela policy de empresa já existente
(`identidade_membro_empresa`), sem policy de escrita nova; aluno em
duas empresas tem o nome em cada vínculo, e falha reverte usuário,
vínculo e evento juntos. Remover usuário ou vínculo apaga a linha e o
nome junto, sem cascata separada. Não há operação de alterar nome,
banir/desbanir, remover vínculo isolado ou vincular usuário existente
hoje; quando existirem, a obrigação é manter `nome_certificado` na
mesma transação do dono, por empresa do titular, usando a policy de
empresa já existente e sem policy nova: alterar o nome em todos os
vínculos de aluno; banir anula o nome em todos (a policy de serviço
exige não-nulo, então a leitura vira `sem_vinculo`) e desbanir restaura
de `identidade_usuario.nome`; vincular/convidar aluno grava o nome na
criação do vínculo. Nome em branco persistido continua
`ErroIdentidade` explícito com causa, não `sem_vinculo`. Atualização
concorrente do vínculo segue a transação do dono: a leitura de serviço
enxerga o nome confirmado no commit, nunca um estado intermediário. A
integração ao consumidor de presença é do branch de integração com o
#34.
