Módulo documentado em [docs/modulos/progresso.md](../../../../docs/modulos/progresso.md).

### Composição

- `criarRouterComProgresso` exige resolver autenticado, banco e adaptadores de catálogo publicado, identidade e Privacidade. O Worker do Servidor Base ainda não resolve sessão nem oferece essas integrações. Não há credenciais, catálogo em memória ou rota alternativa no Worker real.
- A regra inicial de vídeo é 80% da duração publicada. A composição escolhe explicitamente `resolverLimiteVideoPadrao` enquanto Configuração não estiver integrada; quando a regra resolvida estiver disponível, substitui essa porta. Há também a meta inicial de duas aulas; uma escolha do aluno prevalece.
- `consumirEventosComProgresso` entrega `presenca.registrada` ao módulo, usa a identidade do titular resolvida pelo produtor/composição, e grava recibo e conclusões na mesma transação. Fatos que não são de presença seguem o mecanismo de recebimento base.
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
