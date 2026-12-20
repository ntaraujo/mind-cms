Módulo documentado em [docs/modulos/progresso.md](../../../../docs/modulos/progresso.md).

### Composição

- `criarRouterComProgresso` exige resolver autenticado, banco e adaptadores de catálogo publicado e identidade. A composição chama o contrato público de Privacidade para mascarar a reflexão usando a sessão da requisição, sem importar implementação do módulo. O Worker do Servidor Base ainda não resolve sessão nem oferece essas integrações. Não há credenciais, catálogo em memória ou rota alternativa no Worker real.
- Em sessão de aluno, Progresso lê limite de conclusão de vídeo e meta semanal efetiva pelo contrato público `configuracao.minhaConfiguracao({})`; o servidor e o mock usam a sessão da requisição, sem consultar como administrador. Uma escolha de meta do aluno prevalece. Texto e presença não usam o limite de vídeo; a fila não precisa impersonar uma sessão para concluir presença.
- `consumirEventosComProgresso` usa o mesmo dispatcher, recibo e gancho pós-commit da base. Entrega `presenca.registrada` ao módulo na transação sob RLS do titular, mantendo Privacidade e Métricas. Recibo, progresso e eventos novos confirmam ou revertem juntos; a composição interna exige as portas de vínculo ativo de Identidade e de versão publicada de Conteúdo, sem criar sessão artificial.
- Na hora de enviar uma reflexão, o mesmo usuário consulta pelo contrato de Privacidade o consentimento vigente para `bem-estar.reflexoes-temas`, que é distinto do check-in. Só então a regra lexical local lê o texto já mascarado e escolhe um de cinco temas fechados. Sem consentimento, após revogação ou sem correspondência, `tema` é `null`; a reflexão privada continua disponível ao aluno. A jornada vem do catálogo publicado.
- `reflexao.enviada` carrega a referência, a jornada e o tema autorizado, nunca o texto cru ou mascarado. Bem-estar só apresenta tema agregado com o seu corte de privacidade; Integrações não deve transmitir tema individual. Reflexões de seed sem registro explícito de consentimento não geram tema.
- O selo público é projeção mínima isolada. A transação sem sessão só permite leitura pelo código opaco exato; não abre a tabela de certificados, os registros privados do aluno nem um caminho de escrita anônimo. O app monta o link com o código retornado no certificado.
- O mock de Progresso usa a mesma família de rotas, mas recebe catálogo, máscara e identidade do host do mock. A integração do app da #2 deve conectar uma única instância do estado; os payloads históricos exigem atualizar os produtores antigos no ponto de integração.

### Verificação manual da #11

A composição foi exercitada num banco descartável `mind_cms_issue_11`, recriado pelo comando `MIND_ISSUE=11 bun run db:local:reset`. Foram usadas as rotas oRPC reais de Conteúdo (#10) para publicar um curso fictício, as de Progresso (#11) para percorrê-lo, e a de Privacidade (#9) para a máscara. O resolvedor de sessão e os nomes da prova são fictícios, definidos apenas no host local, sem alteração do Worker. Não houve inserção direta das aulas ou dos dados de progresso no banco.

- Matrícula retornou duas aulas. Avanço com posição em 99/100 s, mas só 60 s assistidos, ficou em andamento; repetir o mesmo trecho e voltar para a posição 10 não aumentou a fração.
- Aula de texto foi concluída. A reflexão com CPF fictício retornou `[CPF]` e permaneceu mascarada no painel privativo. Admin recebeu 403, e o aluno da outra empresa não leu reflexões.
- Induzir falha na resolução do nome no fechamento reverteu a transação: vídeo permaneceu em andamento, nenhum selo foi criado e nenhum novo fato foi publicado. Uma nova ação válida chegou a 90%, concluiu e produziu um certificado do curso e um da jornada. Repetir a ação já concluída não emitiu certificado ou fato extra.
- O painel mostrou duas aulas, um curso, seis minutos e a meta semanal escolhida de três aulas. O selo válido abriu sem sessão; código desconhecido recebeu 404.
- Uma aula ao vivo publicada foi concluída ao consumir um envelope sintético pela entrada real do consumidor. Foram publicados dois fatos (início e conclusão); a reentrega do mesmo ID publicou zero.

A prova não cobre login ou navegação no app. A composição final precisa usar a sessão real de Identidade (#6), o resolvedor da Configuração (#8) e o produtor real de presença (#21). A integração deve unificar os registradores de contrato e de schema, propagar os payloads de Métricas (#13) aos produtores do mock da #2, e verificar o app no fluxo completo, sem duplicar estado.

### Revalidação sobre a base com Configuração e Integrações

- PostgreSQL 17 local em banco isolado recriado pelas migrações. Sete tabelas do módulo com RLS/FORCE; papel de aplicação sem `BYPASSRLS` nem superusuário.
- Pelas rotas oRPC, o papel plataforma criou empresa, evento e sessão; aluno da empresa se inscreveu e a chamada do webhook de vídeo produziu uma presença. O dispatcher recebeu o fato emitido pelo servidor. Uma falha no fechamento reverteu recibo, conclusão e saída; a reentrega depois da falha concluiu e emitiu certificados, e repetir o mesmo ID não emitiu nada. O hook foi observado após commit também para evento global de Configuração.
- A rota real de reflexão consultou Privacidade com a mesma sessão. Um CPF fictício apareceu mascarado só no retorno do titular. Sem consentimento, com consentimento de check-in apenas, em outra empresa e após revogação, nenhum tema foi publicado. Com a finalidade dedicada, o envelope teve o tema fechado esperado e a jornada, sem campo de texto. O mesmo roteiro de consentimento, revogação e isolamento passou pelo cliente mock do navegador, com duas contas de demonstração.
- Limites: o roteiro conecta rotas e persistência reais, mas as portas de Conteúdo publicado e de sessão/identidade foram sintéticas no host. A resolução por camada para o aluno e a ligação ao Worker implantado seguem para integração. Não houve alteração de UI, deploy, ligação ao Neon nem validação do painel agregado de Bem-estar sem o #23.

### Porta de nome para o consumidor de presença

O contrato interno é `ContextoServicoCertificado`: ator de Eventos e ID do
recebimento, mais empresa/aluno alvo separados. A composição faz a ligação
por capacidade interna, jamais por rota HTTP. No fechamento, o dono
Identidade retorna apenas `confirmado` com nome ou `sem_vinculo`.
Uma resposta incompleta, com dados extras ou com vínculo revogado reverte a
transação: não confirma o recibo, não emite certificado e não inclui nome em
evento. QA PG17/oRPC local comprovou rollback nesses três casos e replay sem
duplicar selo. As fontes desse ensaio são sintéticas.

A [exceção de RLS](https://github.com/ntaraujo/mind-cms/issues/11#issuecomment-7887659540)
é só para a expressão declarada no schema Drizzle do dono da relação do
perfil. Esta branch não tem as tabelas de perfil e vínculo de Identidade,
portanto não cria policy nem migration. A composição deve ler o nome na
relação existente que não exponha credenciais, restringindo a empresa e o
aluno por vínculo ativo, com ator fixo de serviço e o contexto transacional
já usado pelo banco, sem nova variável de sessão. Não equivale a reutilizar
o escopo amplo de credenciais; limitar linhas não limita as colunas.
A RLS de escrita existente de Progresso mantém a partição do aluno e não
passa a autorizar escrita de serviço. O Worker continua desligado até a
porta real, a migração e o QA de isolamento serem revisados.
