Módulo documentado em [docs/modulos/progresso.md](../../../../docs/modulos/progresso.md).

### Composição

- `criarRouterComProgresso` exige resolver autenticado, banco e adaptadores de catálogo publicado, identidade e Privacidade. O Worker do Servidor Base ainda não resolve sessão nem oferece essas integrações. Não há credenciais, catálogo em memória ou rota alternativa no Worker real.
- A regra inicial de vídeo é 80% da duração publicada. A composição escolhe explicitamente `resolverLimiteVideoPadrao` enquanto Configuração não estiver integrada; quando a regra resolvida estiver disponível, substitui essa porta. Há também a meta inicial de duas aulas; uma escolha do aluno prevalece.
- `consumirEventosComProgresso` entrega `presenca.registrada` ao módulo, usa a identidade do titular resolvida pelo produtor/composição, e grava recibo e conclusões na mesma transação. Fatos que não são de presença seguem o mecanismo de recebimento base.
- O selo público é projeção mínima isolada. A transação sem sessão só permite leitura pelo código opaco exato; não abre a tabela de certificados, os registros privados do aluno nem um caminho de escrita anônimo. O app monta o link com o código retornado no certificado.
- O mock de Progresso usa a mesma família de rotas, mas recebe catálogo, máscara e identidade do host do mock. A integração do app da #2 deve conectar uma única instância do estado; os payloads históricos exigem atualizar os produtores antigos no ponto de integração.
