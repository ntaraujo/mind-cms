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
`marina.duarte@lumen.example`, `renata.azevedo@lumen.example` ou
`laura.nascimento@mind.example`. Preserve o cookie retornado para as rotas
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

## Equivalência da remoção com múltiplos vínculos

O mock representa o mesmo titular em mais de uma empresa: além do vínculo da sessão, a conta fictícia declara os vínculos adicionais, e Marina está na Lumen e na Ponte nos dois lados (mock e seed do servidor). `removerTitular` no mock apaga a conta global, revoga as sessões e registra um `usuario.removido` por empresa do conjunto de vínculos, como o servidor grava um fato por empresa no outbox. `alunoPertenceAMinhaEmpresa`, `membrosDaEmpresa` e a lista de alunos da empresa do mock também consultam o vínculo da empresa do contexto, não só o vínculo da sessão.

## Hipótese: perda de cascata após falha de publicação pós-commit

Hipótese registrada, sem defeito afirmado e sem reprodução pelo fluxo real. Evidência conferida no código: a exclusão e os fatos `usuario.removido` são gravados na mesma transação; a publicação na fila acontece depois do commit; se essa publicação falhar, o atendimento do pedido falha explicitamente e o pedido não é finalizado. Na nova tentativa pelo fluxo normal, o titular já não existe e a operação retorna lista vazia de eventos, sem reler os fatos persistidos no outbox — não há leitor nem republicador do outbox no código atual. Logo, é possível em tese que os fatos fiquem persistidos sem entrega aos consumidores da cascata.

Não foi reproduzida: injetar a falha pelo fluxo real exigiria alterar código ou configuração só para o teste, o que as regras proíbem como gambiarra. Também não há correção especulativa aqui: recuperar a entrega exigiria uma decisão de desenho do coordenador sobre o mecanismo geral de eventos — por exemplo, quem pode reler fatos do outbox de várias empresas sob RLS na repetição autorizada, sem varredura periódica (polling proibido) e sem infraestrutura nova sem decisão registrada. Até essa decisão e uma reprodução autorizada, o item permanece hipótese.

## Medição de CPU no plano hospedado (preparada, não executada)

A issue #6 exige medir o custo de CPU do login hospedado no plano gratuito e registrar o resultado no PR. Esta seção prepara a medição; ela não foi executada e nenhum deploy foi feito nesta frente. Executar só quando o ambiente hospedado estiver disponível e autorizado pelo coordenador, com dados fictícios e segredos apenas em variáveis de ambiente — nunca registrar senha, cookie ou token no PR, em log ou em captura.

Pré-requisitos: head exato com typecheck integral fechado; ambiente hospedado do projeto (Alchemy/Cloudflare e banco de integração) já provisionado pela frente de deploy; contas de demonstração fictícias dos três papéis (aluno, admin, plataforma) criadas pelo seed de demonstração; acesso às métricas/logs que a plataforma já oferece para o Worker e para o Durable Object. Nenhuma instrumentação, dependência ou infraestrutura nova: se as métricas existentes não separarem o tempo de CPU por requisição, parar e pedir decisão registrada antes de acrescentar qualquer mecanismo.

Roteiro: (1) registrar head, stage/ambiente, plano, data e hora (America/Sao_Paulo) e a janela de métricas consultada; (2) para cada papel, entrar pela tela inicial com a conta de demonstração, confirmar a sessão atual e sair — primeira entrada após o deploy ou período ocioso como medida fria e ao menos cinco entradas seguintes como medidas quentes, sem reaproveitar a mesma sessão; (3) repetir uma ordem fora do comum: entrar de novo já autenticado, sair e entrar outra vez, e chamar a sessão atual depois de sair; (4) para cada entrada, anotar status HTTP, tempo de CPU por requisição do Worker e do Durable Object conforme as métricas da plataforma, tempo total observado e qualquer erro de limite de CPU do plano gratuito, sem payload nem credencial.

Registro e critério: publicar no PR uma tabela por papel e condição (fria/quente) com número de medidas, mediana e maior tempo de CPU, status e erros, citando head e ambiente. A medição só comprova o requisito se o login hospedado dos três papéis concluir sem erro de limite de CPU no plano gratuito; se estourar o limite ou a métrica não existir, registrar a falha explicitamente com a causa e devolver a decisão ao coordenador, sem ajustar parâmetro de credencial nem criar caminho alternativo nesta frente.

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
discriminado; só o modo `credenciais` recebe a flag ampla de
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

## Composição das frentes de Identidade (#30 + #70 + #73)

Esta branch compõe, a partir de `main`, a base do PR #30 (com os ajustes locais de equivalência do mock), chaves e membros do PR #70 e o nome para certificado do PR #73. O modo `empresa` usa empresa, ator e a flag `app.identidade_contexto_empresa` do #70 para verificar vínculo e administrar chaves e membros.

O cadastro usa esse mesmo contexto restrito e acrescenta o escopo do novo ID gerado pelo servidor. As policies permitem inserir o usuário e sua conta de senha, e ler essas duas linhas para o `RETURNING` do Better Auth. O índice único de e-mail preserva o conflito mesmo quando a conta de outra empresa está invisível.

Na exclusão autorizada, o escopo vincula a leitura dos vínculos e a remoção ao ID resolvido por Privacidade. A exclusão da conta global dispara as cascatas de banco; somente a transação cujo `DELETE` retorna a linha grava os fatos, um por empresa afetada.

A cadeia de migrations do nome foi consolidada nesta branch (decisão técnica delegada, A/B do PR #73): manter as cinco migrations intermediárias executaria no rebuild policies fora da exceção da #11. Nada mesclado e banco dev refeito pelo seed (AGENTS.md §2.10): as cinco pastas saíram só desta branch nova (originais preservados) e o ORM gerou uma única migration (`20261220184106_identidade_nome_no_vinculo`) com `ADD COLUMN nome_certificado` e a policy de leitura de serviço autorizada. As policies de cadastro e exclusão têm autorização específica posterior. Bancos dev existentes devem ser refeitos pelo seed.
