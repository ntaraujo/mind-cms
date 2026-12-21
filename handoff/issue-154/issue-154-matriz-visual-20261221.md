# Issue 154 — matriz dos campos `visual`

Referência vigente para os campos visuais: `issue-154-conteudo-autoral/packages/seed/conteudo/demonstracao/roteiros-aulas.json`, head `1ff1f7522e52d01aa6d6b66a2a6d2d37169530d8`. Esta atualização incorpora os campos finais de `seguranca-psicologica-na-pratica-07/4` e `accountability-sem-medo-07/5`; as demais linhas mantêm a transcrição anterior, com `produtividade-sustentavel-e-burnout-01/5` proveniente de `issue-154-focus-ampliado.json`. A fonte original externa e as propostas anteriores permanecem preservadas. Cada linha identifica uma ocorrência por slug e índice. Classificação por elemento dominante, com elementos mistos preservados na descrição.

**Classes:** D = diagrama, sequência, relação espacial ou gráfico; T = tabela, colunas, quadro ou estrutura tabular; C = cena ilustrativa ou objetos figurativos; O = outros requisitos textuais, perguntas, listas, cartões ou controles.

**Capacidade da infraestrutura atual:** o gerador usa `drawtext` para título e rótulo, e `drawbox` para barras retangulares. `P` indica representação parcial com texto e/ou retângulos, mediante composição adicional e conteúdo definido; `I` indica que a orientação inclui ilustração, ícones ou formas figurativas para as quais a composição atual não fornece recursos equivalentes. `P` não significa que o campo já esteja implementado. O gerador atual desenha título, rótulo e barra, sem consumir o conteúdo de `visual`.

**Contagem:** 95 ocorrências em 18 aulas: 31 diagramas, 5 estruturas tabulares, 21 cenas ilustrativas e 38 outros requisitos. A análise atribui `P` a 65 e `I` a 30 ocorrências. As classes são exclusivas pela característica dominante; os requisitos mistos continuam descritos literalmente.

| Slug                                   | Índice | Classe | Capacidade | `visual` literal                                                                                                             |
| -------------------------------------- | -----: | :----: | :--------: | ---------------------------------------------------------------------------------------------------------------------------- |
| decisao-sob-pressao-01                 |      1 |   D    |     P      | Uma linha do tempo se estreita entre mensagens, prazo e uma escolha.                                                         |
| decisao-sob-pressao-01                 |      2 |   D    |     P      | Dois caminhos: resposta intuitiva e análise deliberada.                                                                      |
| decisao-sob-pressao-01                 |      3 |   C    |     I      | Profissional reconhece uma situação e confere uma alternativa.                                                               |
| decisao-sob-pressao-01                 |      4 |   O    |     P      | Três cartões: medo, raiva, ansiedade; ao lado, “nomear e escolher”.                                                          |
| decisao-sob-pressao-01                 |      5 |   C    |     I      | Três perguntas em uma folha; relógio marca três minutos.                                                                     |
| decisao-sob-pressao-01                 |      6 |   O    |     P      | Espaço de escrita com a pergunta final.                                                                                      |
| decisao-sob-pressao-07                 |      1 |   D    |     P      | Decisão, passagem de tempo e resultado; anotações originais ficam visíveis.                                                  |
| decisao-sob-pressao-07                 |      2 |   T    |     P      | Duas colunas: “raciocínio no momento” e “resultado observado”.                                                               |
| decisao-sob-pressao-07                 |      3 |   O    |     P      | Cartão com decisão e data; opções; previsão; confiança; revisão.                                                             |
| decisao-sob-pressao-07                 |      4 |   O    |     P      | Exemplo fictício de escolha de prazo, com previsão e data de revisão.                                                        |
| decisao-sob-pressao-07                 |      5 |   O    |     P      | Nota de cinco linhas e lembrete de revisão em 30 dias.                                                                       |
| decisao-sob-pressao-07                 |      6 |   O    |     P      | Pergunta final sobre uma decisão recente.                                                                                    |
| foco-e-atencao-no-trabalho-hibrido-01  |      1 |   C    |     I      | Reunião, mensagem e relatório disputam espaço na mesma tela.                                                                 |
| foco-e-atencao-no-trabalho-hibrido-01  |      2 |   D    |     P      | Linha de trabalho com pequenas interrupções e retomadas.                                                                     |
| foco-e-atencao-no-trabalho-hibrido-01  |      3 |   C    |     I      | Foco representado por um feixe que ilumina uma tarefa.                                                                       |
| foco-e-atencao-no-trabalho-hibrido-01  |      4 |   C    |     I      | Caixa de mensagens ao lado de uma prioridade escrita.                                                                        |
| foco-e-atencao-no-trabalho-hibrido-01  |      5 |   O    |     P      | Registro de dois dias e bloco de 45 minutos no terceiro.                                                                     |
| foco-e-atencao-no-trabalho-hibrido-01  |      6 |   O    |     P      | Pergunta final e espaço para uma resposta curta.                                                                             |
| foco-e-atencao-no-trabalho-hibrido-07  |      1 |   C    |     I      | Uma pessoa fecha o computador e olha pela janela.                                                                            |
| foco-e-atencao-no-trabalho-hibrido-07  |      2 |   C    |     I      | Ícones de lazer, conversa e atividade agradável.                                                                             |
| foco-e-atencao-no-trabalho-hibrido-07  |      3 |   C    |     I      | Janela com árvores, caminho curto e planta em uma mesa.                                                                      |
| foco-e-atencao-no-trabalho-hibrido-07  |      4 |   O    |     P      | Três opções: caminhar, conversar, ficar em silêncio.                                                                         |
| foco-e-atencao-no-trabalho-hibrido-07  |      5 |   O    |     P      | Dois cartões de cinco minutos e escala de zero a dez.                                                                        |
| foco-e-atencao-no-trabalho-hibrido-07  |      6 |   O    |     P      | Pergunta sobre a pausa que mais ajudou.                                                                                      |
| conversas-dificeis-01                  |      1 |   C    |     I      | Pessoa diante de um calendário e de uma conversa ainda por iniciar.                                                          |
| conversas-dificeis-01                  |      2 |   D    |     I      | Três círculos: acontecimento, sentimentos e identidade.                                                                      |
| conversas-dificeis-01                  |      3 |   D    |     I      | Fato, interpretação e emoção em fios separados.                                                                              |
| conversas-dificeis-01                  |      4 |   D    |     P      | Três caminhos: silenciar, atacar, conversar com clareza e cuidado.                                                           |
| conversas-dificeis-01                  |      5 |   O    |     P      | Quatro perguntas em uma folha pessoal.                                                                                       |
| conversas-dificeis-01                  |      6 |   D    |     I      | Três círculos retornam ao lado da pergunta final.                                                                            |
| conversas-dificeis-07                  |      1 |   C    |     I      | Duas pessoas saem de uma reunião com versões diferentes de um combinado.                                                     |
| conversas-dificeis-07                  |      2 |   O    |     P      | Checklist: o quê, quem, quando, acompanhamento.                                                                              |
| conversas-dificeis-07                  |      3 |   T    |     P      | Tabela simples com ação, responsável, prazo e revisão.                                                                       |
| conversas-dificeis-07                  |      4 |   D    |     I      | Balão de reconhecimento e seta para revisão do acordo.                                                                       |
| conversas-dificeis-07                  |      5 |   O    |     P      | Mensagem de até cinco linhas começando por “Pelo que conversamos...”.                                                        |
| conversas-dificeis-07                  |      6 |   O    |     P      | Pergunta final com espaço para uma resposta.                                                                                 |
| significado-no-trabalho-01             |      1 |   D    |     I      | Três círculos: direção, experiência e valores.                                                                               |
| significado-no-trabalho-01             |      2 |   D    |     P      | Três caminhos identificados como emprego, carreira e vocação.                                                                |
| significado-no-trabalho-01             |      3 |   O    |     P      | Quatro palavras: propósito, valor, eficácia, valor próprio.                                                                  |
| significado-no-trabalho-01             |      4 |   D    |     P      | Três listas curtas e uma seta para uma ação repetível.                                                                       |
| significado-no-trabalho-07             |      1 |   C    |     I      | Bússola cercada por autonomia, segurança, cuidado e aprendizagem.                                                            |
| significado-no-trabalho-07             |      2 |   C    |     I      | Balança com estabilidade de um lado e liberdade do outro.                                                                    |
| significado-no-trabalho-07             |      3 |   D    |     P      | Linha do tempo com crescimento, tempo pessoal e contribuição.                                                                |
| significado-no-trabalho-07             |      4 |   T    |     P      | Duas listas e uma coluna de evidências.                                                                                      |
| significado-no-trabalho-07             |      5 |   O    |     P      | Três valores essenciais, três prioridades negociáveis e uma pergunta.                                                        |
| produtividade-sustentavel-e-burnout-01 |      1 |   D    |     P      | Linha do tempo de entregas, energia e qualidade.                                                                             |
| produtividade-sustentavel-e-burnout-01 |      2 |   D    |     P      | Muitas tarefas convergem para poucas prioridades.                                                                            |
| produtividade-sustentavel-e-burnout-01 |      3 |   T    |     P      | Três colunas: prioridade, ritmo e limites.                                                                                   |
| produtividade-sustentavel-e-burnout-01 |      4 |   C    |     I      | Pessoa e equipe ao redor do desenho do trabalho.                                                                             |
| produtividade-sustentavel-e-burnout-01 |      5 |   O    |     P      | Lista com quatro opções: fazer, esperar, delegar ou encerrar.                                                                |
| produtividade-sustentavel-e-burnout-07 |      1 |   C    |     I      | Agenda cheia recebendo um novo cartão de tarefa.                                                                             |
| produtividade-sustentavel-e-burnout-07 |      2 |   T    |     P      | Quadro com “importante agora” e “pode esperar”.                                                                              |
| produtividade-sustentavel-e-burnout-07 |      3 |   D    |     P      | Sequência: fila → opções → prioridade → acordo.                                                                              |
| produtividade-sustentavel-e-burnout-07 |      4 |   C    |     I      | Duas pessoas com interesses compartilhados e critérios objetivos.                                                            |
| produtividade-sustentavel-e-burnout-07 |      5 |   O    |     P      | Exemplo de contraproposta com duas alternativas.                                                                             |
| riscos-psicossociais-no-trabalho-01    |      1 |   D    |     I      | Equipe no centro de um diagrama de demandas, gestão e relações.                                                              |
| riscos-psicossociais-no-trabalho-01    |      2 |   C    |     I      | Ícones para carga, autonomia, clareza, relações e jornada.                                                                   |
| riscos-psicossociais-no-trabalho-01    |      3 |   C    |     I      | Atendimento com metas crescentes, pausas e proteção indicadas.                                                               |
| riscos-psicossociais-no-trabalho-01    |      4 |   D    |     P      | Ciclo de identificar, avaliar, prevenir e monitorar.                                                                         |
| riscos-psicossociais-no-trabalho-01    |      5 |   O    |     P      | Três perguntas: situação, pessoas afetadas, mudança possível.                                                                |
| riscos-psicossociais-no-trabalho-07    |      1 |   C    |     I      | Equipe diante de um quadro de metas, pausas e recursos.                                                                      |
| riscos-psicossociais-no-trabalho-07    |      2 |   O    |     P      | Controles de carga, clareza, autonomia, apoio e relações.                                                                    |
| riscos-psicossociais-no-trabalho-07    |      3 |   D    |     P      | Identificar → avaliar → planejar → implementar → monitorar → revisar.                                                        |
| riscos-psicossociais-no-trabalho-07    |      4 |   D    |     P      | Três faixas: origem, reconhecimento precoce, apoio.                                                                          |
| riscos-psicossociais-no-trabalho-07    |      5 |   O    |     P      | Cartão: risco, ação, responsável, prazo e sinal de melhora.                                                                  |
| seguranca-psicologica-na-pratica-01    |      1 |   C    |     I      | Reunião de equipe; um balão de fala com uma pergunta.                                                                        |
| seguranca-psicologica-na-pratica-01    |      2 |   O    |     P      | Perguntar · pedir ajuda · admitir erro · discordar.                                                                          |
| seguranca-psicologica-na-pratica-01    |      3 |   D    |     P      | Dois eixos: confiança para falar e padrões de trabalho.                                                                      |
| seguranca-psicologica-na-pratica-01    |      4 |   D    |     P      | Inclusão → aprendizagem → contribuição → desafio.                                                                            |
| seguranca-psicologica-na-pratica-01    |      5 |   O    |     P      | Quatro perguntas e uma ação para a semana.                                                                                   |
| seguranca-psicologica-na-pratica-07    |      1 |   C    |     I      | Reunião agradável com perguntas ainda abertas.                                                                               |
| seguranca-psicologica-na-pratica-07    |      2 |   O    |     P      | Questionário com afirmações sobre pedir ajuda e levantar problemas.                                                          |
| seguranca-psicologica-na-pratica-07    |      3 |   O    |     P      | Perguntas · más notícias · vozes diversas · respeito após discordar.                                                         |
| seguranca-psicologica-na-pratica-07    |      4 |   D    |     P      | Respostas sem nomes; detalhes podem identificar pessoas → conversa coletiva com informações seguras → uma ação.              |
| seguranca-psicologica-na-pratica-07    |      5 |   O    |     P      | Cinco a oito perguntas; data; reunião; ação.                                                                                 |
| feedback-erro-e-aprendizagem-01        |      1 |   C    |     I      | Uma conversa com os rótulos situação, impacto e próximo passo.                                                               |
| feedback-erro-e-aprendizagem-01        |      2 |   D    |     I      | Dois círculos: importar-se pessoalmente e desafiar diretamente.                                                              |
| feedback-erro-e-aprendizagem-01        |      3 |   D    |     P      | Situação → comportamento observável → impacto.                                                                               |
| feedback-erro-e-aprendizagem-01        |      4 |   O    |     P      | “O que podemos fazer na próxima vez?”                                                                                        |
| feedback-erro-e-aprendizagem-01        |      5 |   O    |     P      | Situação + impacto + sugestão; conversa de 10 a 15 minutos.                                                                  |
| feedback-erro-e-aprendizagem-07        |      1 |   D    |     P      | Problema identificado → conversa → mudança.                                                                                  |
| feedback-erro-e-aprendizagem-07        |      2 |   O    |     P      | Pedir feedback · compartilhar · testar hipóteses · discutir erros.                                                           |
| feedback-erro-e-aprendizagem-07        |      3 |   D    |     I      | Pessoa e problema separados; alerta antecipado; experimento pequeno.                                                         |
| feedback-erro-e-aprendizagem-07        |      4 |   D    |     I      | Liderança admite limite → equipe investiga → responsável acompanha ação.                                                     |
| feedback-erro-e-aprendizagem-07        |      5 |   O    |     P      | Uma prática nesta semana; reação observada; repetição.                                                                       |
| accountability-sem-medo-01             |      1 |   D    |     P      | Compromisso → atualização → ajuste.                                                                                          |
| accountability-sem-medo-01             |      2 |   O    |     P      | Compromisso claro · aviso cedo · correção de rumo.                                                                           |
| accountability-sem-medo-01             |      3 |   O    |     P      | “Preciso de ajuda” abre alternativas antes do prazo.                                                                         |
| accountability-sem-medo-01             |      4 |   O    |     P      | Fazer o combinado · avisar a mudança · reparar o impacto.                                                                    |
| accountability-sem-medo-01             |      5 |   O    |     P      | Três perguntas sobre um compromisso recente.                                                                                 |
| accountability-sem-medo-07             |      1 |   O    |     P      | Resultado, colaboração e aprendizado em três cartões.                                                                        |
| accountability-sem-medo-07             |      2 |   D    |     P      | Pequenos avanços → percepção de competência.                                                                                 |
| accountability-sem-medo-07             |      3 |   O    |     P      | Entrega compartilhada com contribuições identificadas.                                                                       |
| accountability-sem-medo-07             |      4 |   D    |     P      | Comportamento específico → impacto observado.                                                                                |
| accountability-sem-medo-07             |      5 |   O    |     P      | Reconhecimento em público ou em particular, conforme a preferência da pessoa · mensagem privada · progresso de aprendizagem. |

## Repetições e interpretação

Redações anteriores preservadas como histórico: `seguranca-psicologica-na-pratica-07/4` — “Respostas anônimas → conversa coletiva → uma ação.”; `accountability-sem-medo-07/5` — “Reconhecimento público · mensagem privada · progresso de aprendizagem.” Essas redações constam também das fontes e propostas anteriores e foram sucedidas pelas orientações finais do JSON versionado.

Os campos foram agrupados por igualdade literal: nenhum texto `visual` se repete literalmente. Semelhanças de assunto, como perguntas finais, cartões, círculos, linhas do tempo e sequências, não constituem duplicação literal; suas ocorrências permanecem individualizadas na matriz.

`P` identifica apenas partes que texto e retângulos podem expressar: nomes, rótulos, listas, quadros retangulares e linhas retas construídas com retângulos finos. Setas textuais dependem de cobertura dos glifos pela fonte; convergência, ciclo e caminhos exigem estabelecer as relações visuais. Círculos, fios, pessoas, relógio, ícones e cenas figurativas têm requisitos adicionais. A substituição de uma cena por palavras ou caixas exige decisão editorial: tal aproximação não demonstra equivalência ao campo original.

## Insumos e decisões pendentes

- Texto literal das perguntas, afirmações, exemplos, valores de tabelas, notas e mensagens onde o campo descreve sua existência sem fornecer conteúdo completo; consultar a narração e as fontes editoriais e obter definição editorial quando houver ambiguidade.
- Definição editorial para as relações, agrupamentos, elementos figurativos, aparência e continuidade dos círculos entre `conversas-dificeis-01` índices 2 e 6; esta matriz não estabelece um design.
- Fonte e licença para ilustrações, ícones e outros recursos figurativos; aprovação explícita do procedimento e dos direitos antes de produção. A fonte tipográfica candidata é Arial Regular do Windows, conforme `issue-154-nota-tipografia-20261221.md`; verificar cobertura de todos os caracteres usados.
- Tratamento de conteúdo original e fictício, preservação de acentos, referências e privacidade; confronto da composição efetiva com os 95 campos e pré-voo dos títulos e rótulos sob autorização própria.

Leitura documental: nenhuma imagem, mídia ou avaliação visual foi produzida.
