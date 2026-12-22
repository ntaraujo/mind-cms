# Pré-voo de publicação e aceite manual

Critério da página 1 do case: **“No ar, estável, reproduzível pelo README”**. Comece pelo [README](../README.md). Use o [guia de deploy](deploy.md) para preparar uma cópia própria e a [stack](stack.md) para conferir dependências, modelos e cotas. Este roteiro orienta a verificação; publicar ou alterar um ambiente compartilhado exige autorização específica.

## O que conferir em cada candidato

Registre SHA, data e fuso, modo, perfil fictício, dispositivo, percurso, resultado esperado e observado. Classifique cada item como verificado, falhou, bloqueado ou pendente. Anexe evidências sanitizadas: omita credenciais, cookies, URLs assinadas, identificadores de infraestrutura, QR utilizável, textos pessoais e respostas individuais.

1. **Reprodução.** Em clone limpo, instale pelo lockfile, execute `bun run typecheck` integral e abra o mock pela raiz. Confirme o ponto de entrada com as credenciais fictícias recebidas em privado. Registre separadamente o servidor local e a instalação própria hospedada. Um erro no WASM do selo em Alchemy dev tem histórico na [#269](https://github.com/ntaraujo/mind-cms/issues/269).
2. **Banco e carga.** Diferencie instalação vazia de atualização em cópia povoada. Compare histórico Drizzle, papéis, grants, funções, RLS, extensão `vector` e índice HNSW. Confira a origem efetiva do Hyperdrive e o destino do dispatcher. Em banco já populado, preserve os registros. Valide o manifesto contra objetos, metadados, reprodução, avanço por faixa e legendas. Confira a referência temporal antes de comparar indicadores.
3. **Publicação e estabilidade.** Confira SHA do Actions, versão ativa do Worker, HTTPS, UI e `/rpc` na mesma origem. Faça login e abra `/inicio`, aula, progresso e caixa. Observe erros HTTP, `outcome`, CPU e duração por rota na mesma janela, inclusive falhas. Uma resposta 200 da raiz ou 401 de sessão anônima deixa o percurso autenticado em aberto.
4. **Aluno.** Pela tela inicial, confira pacote, catálogo, recomendação, obrigatórios, meta, aula, progresso após reabrir, agenda, inscrição, ingresso e notificações. Exercite o Tutor com fonte real e pergunta fora do acervo. Registre indisponibilidade do filtro, cota ou modelo. Confira consentimento e privacidade sem divulgar conteúdo sensível.
5. **Administração.** Confira o isolamento entre empresas em sessões fictícias separadas. Compare os períodos de 30 e 90 dias. Para Bem-estar, verifique configuração efetiva, período, filtro de jornada e supressão abaixo de cinco titulares distintos por grupo. Confira auditoria após commit e o desfecho da obrigação de Privacidade. Com a função desligada na configuração, a rota pode devolver listas vazias e registrar auditoria antes de consultar os agregados.
6. **Plataforma.** Confira publicação e versionamento em ambiente de ensaio, acesso por pacote, permissões e origem dos relatórios de qualidade e segurança. Registre a ausência de relatório real do Tutor quando aplicável. Para eventos, produza um fato novo autorizado pelo produto, confira publicação, obrigação, recibo, coordenação e eventual falha ou envio à fila de mensagens mortas. A carga direta não exercita esse caminho.
7. **Telas e aparelhos.** Capture os percursos de cada perfil em 375 e 1280 px, incluindo voltar, refazer e reabrir. Em aparelho autorizado, valide manifesto, ícones, escopo do service worker, instalação por HTTPS e abertura pelo ícone em janela independente. No iOS use Adicionar à Tela de Início. Confira offline e troca de conta sem revelar estado anterior. Para Push, registre assinatura e entrega pelo sistema com o app fechado; caixa e WebSocket são verificações separadas.

## O que a carga reproduz

`db:remoto:carregar-demonstracao` cria contas, empresas, catálogo e história fictícia com agenda, progresso, dados de Bem-estar, mídia e indexação. A data de referência desloca os recortes. O seed somente de identidade e o mock têm finalidades próprias. A publicação recebeu os **complementos operacionais** abaixo, fora da execução padrão do clone.

| Complemento na demonstração | Diferença que o avaliador pode observar                                                                                                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marina na Lumen             | Duas atribuições individuais (`trilhaObrigatoria`, `prioridadeTrilha`), meta de três aulas por semana e três notificações. Na conferência, “Conversas difíceis” apareceu como obrigatório e “Foco e atenção no trabalho híbrido” como recomendação. |
| Turmas recentes             | Acréscimo de 24 matrículas entre Lumen e Ponte, com progresso, conclusões, certificados e projeções. Os indicadores de 30 e 90 dias refletem esse lote. O lote histórico anterior à criação dos vínculos ficou de fora.                             |
| Agenda                      | Inscrição de Marina na live da Lumen de 29/12/2026, ingresso, projeção de métricas e confirmações de notificações. A ação do convite existente foi concluída, preservando a leitura. Inscrição e presença têm significados distintos.               |
| Bem-estar                   | Após a migration 48 e a conferência agregada de seis titulares, o admin demo ativou `bemEstarLigado` só na Lumen. A configuração de empresa preservou as duas atribuições individuais.                                                              |

Os procedimentos privados de complemento não integram os scripts da revisão. Para reproduzir comportamentos na sua cópia, use os perfis e operações oficiais disponíveis, com dados fictícios próprios. A reprodução exata dos números e datas depende também desses complementos. Evite preencher lacunas editando tabelas ou criando respostas e consentimentos em nome de participantes.

## Evidências recentes da demonstração · 22/12/2026, UTC

| Recorte                       | Evidência e alcance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Neon e acesso                 | [#93](https://github.com/ntaraujo/mind-cms/issues/93) e [#23](https://github.com/ntaraujo/mind-cms/issues/23): histórico de 42 → 47 → 48 migrations, hashes conferidos na aplicação, dispatcher exclusivo, função de agregados e grants mínimos. Na última etapa foram preservadas as contagens de dados de Bem-estar e consentimentos.                                                                                                                                                                                                             |
| Lumen, por volta de 08:21     | Após a ativação, uma consulta conjunta e a tentativa de reversão receberam 503. Em sessão própria posterior, configuração ativa, RPC de agregados e catálogo responderam 200 separadamente. Nos 90 dias, Flow, Focus e Mastery retornaram cada um média 4/5 e seis respondentes; zero temas. Duas leituras auditadas, dois recibos confirmados, coordenações concluídas e um evento de configuração aceito. O primeiro logout recebeu 503; o segundo terminou com 200. Verificação de contrato e pós-commit, anterior ao deploy da correção de CPU. |
| Worker após a correção de CPU | [Deploy](https://github.com/ntaraujo/mind-cms/actions/workflows/deploy.yml) concluído. Na [#275](https://github.com/ntaraujo/mind-cms/issues/275), entre 08:31:55 e 08:34:47, houve 27 respostas 200 em 27 chamadas observadas: 17 de sessão, cinco de progresso próprio, quatro de progresso da aula e uma da caixa. Zero 503 nessas quatro rotas na janela; antes havia ocorrências de `exceededCpu`. A amostra curta limita a conclusão sobre estabilidade prolongada.                                                                           |

## Tear externo · 22/12/2026

Os ensaios usaram cópias isoladas, componentes reais do produto, clientes fictícios e serviços simulados. As seis correções passaram na base histórica (código equivalente a `9a6224ed`). Para a rodada final, a revisão sanitizada equivalente é `3d492748e1b37205161d0b765375aa98ebb32f41`. A comparação dos 901 arquivos com a revisão ensaiada encontrou diferenças apenas em dois documentos. As adaptações ficaram no laboratório e preservaram as gravações originais.

**Dois casos passaram intactos.** O convite (#127) passou nas 400 asserções sobre o arquivo de calendário. Na sala (#125), com o avanço do relógio virtual, a sessão apareceu com QR no início e saiu da lista no encerramento.

**Três casos passaram após adaptações no laboratório:**

- **Painel (#124):** com dados fictícios explícitos e seletores atualizados, a tela mostrou separadamente 0 inscritos e 9 presentes.
- **Avisos (#133):** com o contexto do layout e o controle de leitura atuais, a confirmação permaneceu válida quando chegou a resposta atrasada de leitura. A exploração adicional cobriu 50 execuções e 96 passos.
- **Aula (#132):** com as dependências atuais da rota e o filtro simulado, a aula de destino permaneceu disponível para conclusão e não recebeu o certificado da aula anterior. Cada roteiro de retorno passou em 12 execuções, somando 48 passos por roteiro: seis erros simulados, quatro certificados e dois sucessos simples.

**Tutor (#141):** após ajustar a abertura pelo menu da conversa, o cenário `NAO_AUTENTICADO` passou em seis passos. A interface preservou o histórico e exibiu o erro de sessão. A retenção teve dois resultados distintos:

1. A resposta simulada antiga `{ agenda: "falhou" }` limpou o histórico sem exibir o aviso esperado. Essa resposta está fora do [contrato atual](../packages/contrato/src/tutor.ts), que só admite `{ agenda: "cancelada" }` como sucesso de `apagarConversa`.
2. Em outra cópia do ensaio, apenas o cliente fictício mudou para rejeitar a operação com `INTERNAL_SERVER_ERROR`. Nas duas execuções de seis passos, a interface preservou o histórico, fechou o diálogo e mostrou um alerta genérico de falha na exclusão. O replay terminou com código 1: a asserção histórica `resposta-remove-historico` exigia remoção, incompatível com esse erro. A asserção seguinte, sobre o aviso específico de retenção, ficou sem execução.

A leitura do código identificou como o servidor traduz a falha de cancelamento em erro público. O ensaio observou a reação da interface ao erro simulado. Servidor real, persistência no banco e aceite do fluxo completo ficaram fora desse ensaio.

### Exploração em Chromium: confirmação seguida de falha de leitura

**Defeito de apresentação [#286](https://github.com/ntaraujo/mind-cms/issues/286) (consulte a issue para o estado atual).** Quando a leitura de progresso falhou após a confirmação de A, a tela de erro substituiu a aula aberta. O Tear reproduziu cada exemplo reduzido duas vezes com o código original:

1. **Texto, 2 passos:** marcar A como concluída → confirmar com certificado e simular falha na releitura. A conclusão e o certificado ficaram ocultos.
2. **Texto, 3 passos:** iniciar a conclusão de A → abrir B → confirmar A e simular falha na releitura. B desapareceu.
3. **Vídeo, 3 passos:** assistir aos primeiros 12 segundos de A → abrir B durante a gravação → confirmar A e simular falha na releitura. B também desapareceu.

**Candidato [#287](https://github.com/ntaraujo/mind-cms/pull/287) (`8ce2b045`):** os três replays duplos passaram com 20, 27 e 29 intercâmbios idênticos, respectivamente. A falha continuava programada para a próxima leitura, mas a confirmação deixou de disparar essa releitura. O resultado se limita ao laboratório.

**Controles e cobertura observada no React:**

- **Aula:** a versão histórica reproduziu os dois casos de texto. Com a releitura disponível, passaram 16 sequências de texto e 10 de vídeo. Os controles detectaram a omissão do certificado e o reenvio de trecho confirmado, ambos plantados no laboratório.
- **Avisos:** em 9 de 32 sequências, a leitura antiga chegou após a confirmação. O sino ficou sem selo e o botão de confirmar permaneceu ausente. O replay de quatro passos fez o botão reaparecer nos controles histórico e plantado.
- **Tutor:** em 24 sequências com perguntas simultâneas, a resposta antiga ficou fora da nova aula. Seis incluíram fechar e reabrir o painel. O relógio virtual provocou quatro cancelamentos com erro visível em oito ensaios. O controle detectou a troca de trecho plantada no adaptador.

O Chromium executou componentes, roteador, loader, fila e player reais com clientes fictícios e intervalos de mídia sintéticos. A exploração cobriu a interface e o estado local. Reprodução nativa, servidor, IA, persistência e celular ficaram fora do ensaio.

**Pendências de aceite nesta revisão:** matriz completa de perfis e larguras, instalação e uso em celular físico, offline e entrega de Push com app fechado. Registre cada resultado conforme for observado.

## Histórico separado

O ensaio local da #27, em composição não publicada, verificou 516 arquivos em seis projetos e aplicou 43 migrations em PostgreSQL 17.12 com pgvector 0.8.0. Duas execuções do antigo `db:seed` produziram o mesmo JSON: duas empresas, três jornadas, nove cursos, 54 aulas, quatro documentos, dois eventos e duas sessões; 18 vídeos ficaram pendentes. Nas 22 tabelas auditadas havia ENABLE e FORCE RLS. Esses resultados pertencem àquela composição. Os comandos atuais estão em [deploy](deploy.md).

Os cenários gravados de sala da [#125](https://github.com/ntaraujo/mind-cms/issues/125) e do [PR #129](https://github.com/ntaraujo/mind-cms/pull/129) usaram Tear externo e cliente fictício. O [guia da stack](stack.md) aponta para o laboratório e a base histórica de reprodução.
