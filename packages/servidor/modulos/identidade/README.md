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

A família pública de gestão de chaves é `identidade.chavesApi`
(listar, criar e revogar), montada no servidor para o papel `admin` da
empresa, como no mock. A criação devolve o segredo só no momento da
emissão; a listagem devolve metadados (nome, escopos, prefixo público
`mind_` com os caracteres iniciais, criação e último uso), nunca o
segredo nem o hash — em repouso fica só o hash do Better Auth. Sem
limite de requisições por chave: o estado final não o prevê. A
verificação de chave existente preserva o algoritmo e projeta o ID
público, empresa e escopos para as rotas de domínio; cada rota decide
qual escopo exige. Revogar id inexistente ou de outra empresa devolve
não encontrado. Gestão de chaves e `identidade.membrosDaEmpresa` rodam no contexto restrito da identidade (empresa, usuário e flag própria do módulo), sem liberar a flag de credenciais: a transação alcança só as chaves/vínculos da empresa, os usuários vinculados a ela e as sessões do próprio ator (leitura e limpeza de sessão expirada); conta, verificação, usuários de outras empresas e sessões de terceiros ficam fora do alcance, e transações de outros módulos não ganham essa leitura só por definir a empresa. `identidade.membrosDaEmpresa` lista os vínculos da
empresa do contexto para o `admin`, com auditoria de leitura sensível;
`cargo` sai nulo porque é dado do perfil inicial, de outro módulo.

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
