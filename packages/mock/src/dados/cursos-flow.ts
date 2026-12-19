import type { CursoSemente } from "./tipos";

export const cursosFlow: readonly CursoSemente[] = [
  {
    slug: "decisao-sob-pressao",
    pilar: "flow",
    titulo: "Decisão sob pressão",
    subtitulo:
      "Como separar reação de escolha quando o prazo aperta e o risco é real.",
    descricao:
      "Sob pressão, o julgamento encurta caminhos que nem sempre levam aonde você quer. Este curso mostra como perceber esse movimento, regular a reação e decidir com mais clareza, sozinho ou com o time.",
    objetivos: [
      "Reconhecer quando a pressão está conduzindo a decisão",
      "Usar pausas curtas para regular a reação antes de escolher",
      "Revisar decisões passadas para aprender sem procurar culpados",
    ],
    modulos: [
      {
        slug: "o-que-a-pressao-faz-com-o-julgamento",
        titulo: "O que a pressão faz com o julgamento",
        aulas: [
          {
            slug: "dois-modos-de-pensar",
            titulo: "Dois modos de pensar sob prazo",
            resumo:
              "Como a pressa favorece respostas rápidas e quando vale a pena desacelerar.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Grande parte das escolhas do dia acontece sem esforço consciente: você lê o tom de um e-mail, percebe que uma reunião azedou, responde a uma pergunta conhecida. Kahneman descreve esse modo como rápido, automático e econômico. Ele funciona bem na maior parte do tempo, porque se apoia em padrões já vividos. O problema aparece quando a situação parece familiar, mas não é.",
                  "O outro modo é lento e deliberado. Ele compara alternativas, faz contas, procura o que está faltando. Também é caro: consome atenção e cansa. Sob prazo curto, com várias demandas ao mesmo tempo, esse modo tende a ser poupado, e a primeira resposta que vem à cabeça ganha ar de conclusão. Não é falta de competência; é o funcionamento normal de quem está sobrecarregado.",
                  "O ponto prático não é desconfiar de toda intuição, mas saber quando ela merece uma segunda olhada. Três sinais ajudam: a decisão é difícil de reverter, envolve muita gente ou dinheiro, ou você percebe irritação e urgência mais fortes que o habitual. Quando um desses sinais aparece, vale trocar alguns minutos de velocidade por uma pergunta deliberada sobre o que você pode estar deixando de ver.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Marque as decisões que pedem segunda olhada",
                passos: [
                  "Liste três decisões que você precisa tomar nesta semana.",
                  "Para cada uma, anote se é difícil de reverter, se afeta muita gente e como você está se sentindo em relação a ela.",
                  "Nas que somarem dois sinais ou mais, reserve dez minutos para escrever uma alternativa que você ainda não considerou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual foi a última decisão que você tomou rápido demais, e o que teria mudado se tivesse parado por cinco minutos?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Kahneman, D.",
                    ano: 2011,
                    titulo: "Thinking, Fast and Slow",
                  },
                ],
              },
            ],
          },
          {
            slug: "quando-a-experiencia-ajuda",
            titulo: "Quando a experiência ajuda e quando engana",
            resumo:
              "O papel do reconhecimento de padrões nas decisões rápidas de quem já viu muitos casos.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Pessoas experientes costumam decidir rápido e bem, mesmo sem comparar opções. Nesta aula, vamos entender por quê.",
              "Gary Klein observou profissionais em situações de alta pressão e viu que eles reconhecem padrões antes de analisar alternativas.",
              "A primeira opção que vem à mente costuma ser boa quando a pessoa já viveu muitos casos parecidos e soube se acertou.",
              "Antes de agir, essas pessoas simulam mentalmente a opção escolhida. Se a simulação trava em algum ponto, ajustam o plano.",
              "A intuição engana quando o cenário é novo, quando o retorno demora a chegar ou quando a semelhança com casos antigos é só aparente.",
              "Uma pergunta simples ajuda: quantas vezes eu já vi exatamente esta situação, e como soube se acertei?",
              "Se a resposta for poucas vezes, trate a intuição como hipótese e procure alguém que conheça melhor esse terreno.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Em ambientes de alta pressão, profissionais experientes raramente listam opções e comparam prós e contras. Klein observou que eles reconhecem a situação como parecida com outras que já viveram, e essa leitura já traz junto uma forma de agir. A decisão parece instantânea porque o trabalho de comparação foi feito antes, ao longo de anos de prática e de retorno sobre o que funcionou.",
                  "Esse reconhecimento não é cego. Antes de executar, a pessoa costuma imaginar a ação se desenrolando: o que acontece primeiro, quem reage, onde pode travar. Quando a simulação encontra um problema, ela ajusta o plano ou passa para a próxima opção. É um processo rápido, mas ainda é um processo, e pode ser praticado de forma intencional.",
                  "A mesma habilidade engana em terrenos novos. Uma reestruturação que lembra outra, um cliente que parece com um antigo, um mercado que mudou de regras: a semelhança de superfície ativa um padrão que já não se aplica. Por isso a pergunta útil não é se você confia na sua intuição, mas se ela foi treinada em situações como esta, com retorno claro sobre os acertos.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Simule antes de executar",
                passos: [
                  "Escolha uma decisão que você pretende tomar nos próximos dias com base na própria experiência.",
                  "Descreva em poucas linhas como a ação vai se desenrolar, passo a passo, e marque o ponto em que ela pode travar.",
                  "Mostre a simulação a alguém que conhece aquele contexto e pergunte o que você não está vendo.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que tipo de situação a sua experiência é confiável, e em qual ela só parece ser?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Klein, G.",
                    ano: 1998,
                    titulo: "Sources of Power: How People Make Decisions",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "regular-antes-de-decidir",
        titulo: "Regular antes de decidir",
        aulas: [
          {
            slug: "dar-nome-ao-que-sente",
            titulo: "Dar nome ao que você sente",
            resumo:
              "Por que descrever a emoção em palavras ajuda a recuperar a clareza num momento tenso.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Num momento tenso, a emoção costuma chegar antes do raciocínio. Você recebe uma mensagem atravessada, sente o corpo esquentar e já está escrevendo a resposta. Tentar ignorar o que sente raramente funciona: a emoção continua ali, só que fora do campo de visão, influenciando o tom e a escolha das palavras.",
                  "Uma alternativa simples é nomear o estado com precisão. Lieberman e colegas observaram que descrever a emoção em palavras reduz a resposta de regiões cerebrais ligadas à reação emocional. Na prática, dizer para si mesmo “estou irritado porque me senti exposto na frente do time” cria uma pequena distância entre você e a reação, e essa distância abre espaço para escolher.",
                  "Quanto mais específico o nome, melhor. Estressado é genérico; preocupado com o prazo, frustrado com a falta de resposta ou envergonhado pelo erro dizem mais sobre o que está acontecendo e apontam para ações diferentes. Não é preciso falar em voz alta nem compartilhar com ninguém. O exercício é interno, leva segundos e pode ser feito no meio de uma reunião.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Nomeie antes de responder",
                passos: [
                  "Na próxima mensagem ou reunião que mexer com você, pare antes de responder.",
                  "Escreva em uma linha o que está sentindo e o que provocou esse sentimento, com a palavra mais precisa que encontrar.",
                  "Só então decida se responde agora, mais tarde ou de outra forma.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quais emoções você tem mais dificuldade de reconhecer em si mesmo durante o trabalho?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Lieberman, M. D. et al.",
                    ano: 2007,
                    titulo:
                      "Putting Feelings Into Words: Affect Labeling Disrupts Amygdala Activity in Response to Affective Stimuli",
                  },
                ],
              },
            ],
          },
          {
            slug: "reavaliar-a-situacao",
            titulo: "Reavaliar a situação em vez de engolir a emoção",
            resumo:
              "A diferença entre mudar a leitura do que aconteceu e apenas esconder o que você sente.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Duas estratégias diferentes",
                paragrafos: [
                  "Gross organizou o estudo da regulação emocional em torno de um ponto simples: dá para agir sobre a emoção em momentos diferentes. Uma das estratégias mais estudadas é a reavaliação, que muda a interpretação da situação antes que a emoção ganhe força. Outra é a supressão, que tenta esconder a expressão do que já está sendo sentido.",
                  "Por fora, as duas podem parecer iguais: a pessoa mantém a calma na reunião. Por dentro, são bem diferentes. Suprimir pede esforço contínuo, consome atenção e tende a deixar a conversa mais rígida. Reavaliar exige um trabalho no início, mas depois libera energia para pensar no problema em vez de vigiar a própria expressão.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Como reavaliar na prática",
                paragrafos: [
                  "Reavaliar não é fingir que está tudo bem. É procurar uma leitura igualmente verdadeira e mais útil. Um cliente que cobra em tom duro pode estar sob pressão da própria liderança. Um prazo impossível pode ser a chance de negociar escopo com dados. A pergunta é: que outra explicação plausível existe para isto, e o que ela me permite fazer?",
                  "A reavaliação tem limites. Quando a situação é de fato injusta ou insegura, mudar a interpretação não resolve, e a emoção está sinalizando algo que precisa de ação. Nesses casos, regular serve para agir com mais clareza, não para aceitar o inaceitável. Saber distinguir uma coisa da outra também faz parte da habilidade.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Escreva duas leituras para o mesmo fato",
                passos: [
                  "Escolha uma situação desta semana que provocou uma reação forte em você.",
                  "Escreva a interpretação que surgiu primeiro e, ao lado, outra explicação plausível para o mesmo fato.",
                  "Decida o próximo passo com base na segunda leitura e observe se a conversa muda.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que situações você costuma engolir o que sente, e o que isso custa depois?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Gross, J. J.",
                    ano: 1998,
                    titulo:
                      "The Emerging Field of Emotion Regulation: An Integrative Review",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "decidir-com-o-time",
        titulo: "Decidir com o time",
        aulas: [
          {
            slug: "pedir-discordancia",
            titulo: "Pedir discordância antes de fechar",
            resumo:
              "Como criar condições para o time apontar riscos antes que a decisão esteja tomada.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quando o prazo aperta, quem lidera tende a chegar à reunião com a decisão quase pronta. O time percebe e passa a confirmar em vez de questionar. Edmondson chama de segurança psicológica a crença compartilhada de que é possível falar sobre dúvidas, erros e discordâncias sem ser punido ou humilhado. Sob pressão, essa crença é a primeira a enfraquecer.",
                  "Segurança psicológica não significa ausência de cobrança nem conversa sempre confortável. Significa que a informação ruim chega cedo. Em decisões difíceis, isso vale muito: o risco que alguém do time já viu, mas não mencionou, costuma ser exatamente o que vai aparecer depois, quando corrigir sai mais caro.",
                  "Pedir discordância precisa ser explícito e específico. Perguntar se alguém tem dúvida, no fim da reunião, quase nunca funciona. Funciona melhor nomear o que você quer ouvir: o que pode dar errado nesta escolha, o que estamos ignorando, quem discorda e por quê. E, quando alguém discorda, a primeira reação de quem lidera ensina ao time se vale a pena fazer isso de novo.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Abra espaço para o contra",
                passos: [
                  "Na próxima decisão de equipe, apresente a proposta como rascunho, não como conclusão.",
                  "Peça que cada pessoa aponte um risco ou uma objeção antes de qualquer defesa da proposta.",
                  "Agradeça cada objeção e registre o que mudou na decisão por causa delas.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que as pessoas do seu time deixam de dizer a você quando o prazo está curto?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Edmondson, A. C.",
                    ano: 2018,
                    titulo: "The Fearless Organization",
                  },
                ],
              },
            ],
          },
          {
            slug: "prestar-contas-sem-paralisar",
            titulo: "Prestar contas sem paralisar",
            resumo:
              "Como a forma de cobrança muda a qualidade do raciocínio de quem decide.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Saber que vai precisar explicar uma decisão muda a forma de pensar. Lerner e Tetlock revisaram estudos sobre esse efeito e mostraram que ele depende de como a cobrança é feita. Em certas condições, prestar contas leva a um raciocínio mais cuidadoso. Em outras, leva a pessoa a defender a posição que imagina agradar a quem vai avaliar.",
                  "Uma distinção ajuda bastante: cobrar pelo processo ou apenas pelo resultado. Quando a pessoa sabe, antes de decidir, que vai explicar como pensou, quais dados considerou e quais alternativas descartou, tende a examinar melhor o problema. Quando sabe que será julgada só pelo resultado, a tendência é se proteger, adiando escolhas ou buscando a opção que parece mais defensável.",
                  "Para quem lidera, isso tem uma consequência direta. A pergunta que você faz depois de uma decisão ensina como o time vai decidir da próxima vez. Perguntar quem errou produz defesa. Perguntar o que sabíamos na hora, o que consideramos e o que faríamos diferente produz aprendizado e, com o tempo, decisões mais bem pensadas.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Combine a prestação de contas antes",
                passos: [
                  "Antes de delegar uma decisão importante, diga à pessoa que vai conversar com ela sobre o raciocínio, não só sobre o resultado.",
                  "Combine o que ela deve registrar: dados usados, alternativas descartadas e o principal risco.",
                  "Na conversa depois, comece pelas perguntas de processo antes de comentar o resultado.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quando você precisa justificar uma decisão, está pensando no problema ou em quem vai avaliar?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Lerner, J. S. e Tetlock, P. E.",
                    ano: 1999,
                    titulo: "Accounting for the Effects of Accountability",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "aprender-com-a-decisao",
        titulo: "Aprender com a decisão",
        aulas: [
          {
            slug: "pequenas-perdas",
            titulo: "Pequenas perdas como fonte de aprendizado",
            resumo:
              "Por que falhas pequenas e bem desenhadas ensinam mais do que um histórico só de acertos.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma sequência longa de sucessos tem um efeito colateral pouco percebido: reforça a confiança no jeito atual de fazer e reduz a atenção a sinais de mudança. Sitkin argumentou que pequenas perdas, quando acontecem em escala controlada, servem de alerta e de estímulo para experimentar. Elas mostram onde o modelo mental está desatualizado enquanto o custo de corrigir ainda é baixo.",
                  "Cannon e Edmondson observaram que a maioria das organizações sabe, em teoria, que falhar ensina, mas tem dificuldade de aprender na prática. As pessoas evitam reconhecer falhas por medo de exposição, e as estruturas raramente criam momento para analisá-las. O resultado é que as falhas pequenas passam despercebidas até virarem uma falha grande.",
                  "Sob pressão, o instinto é eliminar qualquer chance de erro. Uma alternativa mais útil é escolher onde errar barato: testar uma ideia com um cliente antes de levar a todos, rodar uma mudança em uma equipe antes da área inteira, decidir com prazo de revisão marcado. Uma decisão difícil fica mais leve quando é desenhada para ensinar.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Transforme uma decisão em teste",
                passos: [
                  "Escolha uma decisão desta semana que você está adiando por medo de errar.",
                  "Defina uma versão menor dela, com escopo limitado e uma data para avaliar o resultado.",
                  "Combine com o time o que vocês vão observar para decidir se ampliam, ajustam ou param.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual foi a última falha pequena que você ignorou, e o que ela poderia ter avisado?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Sitkin, S. B.",
                    ano: 1992,
                    titulo:
                      "Learning Through Failure: The Strategy of Small Losses",
                  },
                  {
                    autoria: "Cannon, M. D. e Edmondson, A. C.",
                    ano: 2005,
                    titulo:
                      "Failing to Learn and Learning to Fail (Intelligently)",
                  },
                ],
              },
            ],
          },
          {
            slug: "revisao-de-decisao",
            titulo: "Uma revisão de decisão em vinte minutos",
            resumo:
              "Um roteiro curto para olhar uma decisão passada sem procurar culpados.",
            duracaoMinutos: 11,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Por que revisar decisões",
                paragrafos: [
                  "Revisar só as decisões que deram errado cria uma distorção. Um bom resultado pode ter vindo de sorte, e um resultado ruim pode ter vindo de uma escolha bem feita num cenário adverso. Olhar o processo, e não apenas o desfecho, é o que permite separar uma coisa da outra e melhorar a próxima decisão.",
                  "Cannon e Edmondson sugerem que aprender com falhas exige identificá-las, analisá-las e experimentar de forma deliberada. A revisão de decisão cobre os dois primeiros movimentos de forma rápida. Ela não precisa de relatório nem de reunião longa. Precisa de um momento marcado, de perguntas fixas e de um clima em que dizer “eu não sabia disso” seja aceito.",
                ],
              },
              {
                tipo: "texto",
                titulo: "O roteiro",
                paragrafos: [
                  "Comece pelo contexto: o que sabíamos quando decidimos, quanto tempo tínhamos e quais opções estavam na mesa. Depois, olhe o que aconteceu e o que surpreendeu. Em seguida, separe o que dependia da decisão do que dependia de fatores fora do controle. Feche com uma única mudança concreta para a próxima vez, com responsável e data.",
                  "Vinte minutos são suficientes se o roteiro for respeitado. O papel de quem conduz é manter as perguntas no processo e evitar que a conversa vire busca de culpados. Quando alguém diz “quem deveria ter visto isso”, vale reformular para “o que nos teria ajudado a ver isso antes”.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Revise uma decisão recente",
                passos: [
                  "Escolha uma decisão das últimas semanas, com resultado bom ou ruim.",
                  "Reúna quem participou por vinte minutos e percorra as quatro perguntas: contexto, surpresas, o que dependia da decisão e o que muda.",
                  "Registre a mudança combinada em um lugar visível para o time.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que decisão sua deu certo por motivos que você não controlava?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Cannon, M. D. e Edmondson, A. C.",
                    ano: 2005,
                    titulo:
                      "Failing to Learn and Learning to Fail (Intelligently)",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "foco-e-atencao-no-trabalho-hibrido",
    pilar: "flow",
    titulo: "Foco e atenção no trabalho híbrido",
    subtitulo:
      "Como proteger a atenção entre reuniões, mensagens e trocas de contexto.",
    descricao:
      "Entre casa, escritório e ferramentas de mensagem, a atenção passou a ser disputada o dia inteiro. Este curso ajuda a entender para onde ela vai e a criar acordos, rotinas e pausas que devolvem tempo de trabalho concentrado.",
    objetivos: [
      "Identificar as interrupções que mais fragmentam o seu dia",
      "Proteger blocos de trabalho concentrado na agenda",
      "Criar acordos de disponibilidade com o time",
    ],
    modulos: [
      {
        slug: "onde-a-atencao-se-perde",
        titulo: "Onde a atenção se perde",
        aulas: [
          {
            slug: "o-que-a-interrupcao-cobra",
            titulo: "O que a interrupção cobra",
            resumo:
              "Como interrupções frequentes aceleram o ritmo e aumentam o estresse, mesmo quando a tarefa termina.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "No trabalho híbrido, a interrupção raramente bate à porta. Ela chega como notificação, menção num canal, chamada rápida que não estava na agenda. Cada uma parece pequena. Somadas, fazem com que boa parte do dia seja vivida em pedaços, com a sensação de ter estado ocupado o tempo todo e ter avançado pouco no que importava.",
                  "Mark, Gudith e Klocke estudaram o que acontece quando pessoas são interrompidas durante uma tarefa. Um achado chama atenção: quem é interrompido tende a compensar trabalhando mais rápido, e a tarefa pode até terminar no prazo. O preço aparece em outro lugar, na forma de mais estresse, mais frustração e mais sensação de esforço.",
                  "Isso muda a forma de avaliar o problema. Se olharmos só para entregas, as interrupções parecem inofensivas. Se olharmos para o desgaste de quem entrega, elas cobram caro, e a conta chega no fim do dia ou no fim do trimestre. Reduzir interrupções, então, não é só uma questão de produtividade; é também uma questão de saúde no trabalho.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mapeie suas interrupções por dois dias",
                passos: [
                  "Durante dois dias, anote cada interrupção: de onde veio, quanto durou e se era urgente de fato.",
                  "No fim, agrupe por origem e veja quais canais concentram a maior parte.",
                  "Escolha um canal para ajustar na semana seguinte, como silenciar notificações em certos horários.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quantas das interrupções que você recebe poderiam esperar uma hora sem prejuízo para ninguém?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Mark, G., Gudith, D. e Klocke, U.",
                    ano: 2008,
                    titulo:
                      "The Cost of Interrupted Work: More Speed and Stress",
                  },
                ],
              },
            ],
          },
          {
            slug: "residuo-de-atencao",
            titulo: "O resíduo que fica da tarefa anterior",
            resumo:
              "Por que a mente demora a sair de uma tarefa inacabada e como fechar a transição.",
            duracaoMinutos: 4,
            formato: "video",
            roteiro: [
              "Você sai de uma reunião e abre o próximo documento, mas parte da cabeça continua na conversa anterior.",
              "Sophie Leroy chamou esse fenômeno de resíduo de atenção: pensamentos sobre a tarefa anterior que acompanham você na seguinte.",
              "O resíduo tende a ser maior quando a tarefa anterior ficou inacabada.",
              "Com resíduo, o desempenho na nova tarefa cai, mesmo que você sinta que já mudou de assunto.",
              "Uma forma de reduzir o efeito é fechar a transição: anotar onde parou e qual é o próximo passo.",
              "Esse registro sinaliza que o assunto está guardado e pode ser retomado depois.",
              "Na agenda, deixar alguns minutos entre compromissos ajuda a fazer esse fechamento antes de começar outra coisa.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Trocar de tarefa não é instantâneo. Leroy mostrou que, ao passar de uma atividade para outra, parte da atenção continua presa à anterior. Ela chamou esse efeito de resíduo de atenção. Quem está com resíduo pensa na tarefa que deixou para trás enquanto tenta se concentrar na nova, e o desempenho na nova tarefa tende a cair.",
                  "O resíduo é maior quando a tarefa anterior ficou incompleta, situação comum em dias de agenda cheia. Uma reunião termina sem decisão, um e-mail fica pela metade, um problema é interrompido por outro. A mente continua tentando resolver o que ficou em aberto, mesmo quando você já está em outra janela, com outras pessoas, em outro assunto.",
                  "Uma prática simples ajuda a reduzir o efeito: antes de mudar, registrar onde você parou e qual é o próximo passo. Não precisa ser detalhado. Uma linha num bloco de notas basta para sinalizar que o assunto está guardado. Em equipes híbridas, combinar intervalos curtos entre reuniões dá tempo para esse registro acontecer.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Feche cada transição com uma linha",
                passos: [
                  "Mantenha um bloco de notas aberto durante o dia.",
                  "Antes de trocar de tarefa ou entrar em reunião, escreva onde parou e qual é o próximo passo.",
                  "No fim da semana, observe se ficou mais fácil retomar o que estava em aberto.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que assunto inacabado costuma acompanhar você de uma reunião para a outra?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Leroy, S.",
                    ano: 2009,
                    titulo:
                      "Why Is It So Hard to Do My Work? The Challenge of Attention Residue When Switching Between Work Tasks",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "proteger-o-trabalho-profundo",
        titulo: "Proteger o trabalho profundo",
        aulas: [
          {
            slug: "blocos-de-trabalho-profundo",
            titulo: "Blocos de trabalho profundo na agenda",
            resumo:
              "Como reservar e defender períodos de concentração sem se isolar do time.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Newport chama de trabalho profundo as atividades feitas em concentração plena, sem distrações, que exigem o máximo da capacidade cognitiva. Escrever uma proposta, analisar dados com cuidado, desenhar uma solução nova. Em oposição, o trabalho raso é o que pode ser feito com atenção dividida, como responder mensagens rotineiras ou atualizar planilhas.",
                  "O trabalho raso não é inútil, mas tende a ocupar todo o espaço disponível. Ele é visível, gera resposta imediata e dá sensação de produtividade. O trabalho profundo, ao contrário, avança devagar e sem plateia. Se nada for feito para protegê-lo, ele vai sendo empurrado para a noite, para o fim de semana ou para nunca.",
                  "Proteger esse tempo começa pela agenda. Blocos fixos, de uma a duas horas, marcados como compromisso, funcionam melhor do que a intenção genérica de se concentrar quando der. No trabalho híbrido, vale escolher os dias em que esses blocos rendem mais, por exemplo os de casa, e deixar os dias presenciais para conversas e decisões em grupo.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reserve dois blocos nesta semana",
                passos: [
                  "Escolha duas janelas de pelo menos noventa minutos e marque na agenda com o nome da tarefa.",
                  "Durante o bloco, feche o e-mail e as ferramentas de mensagem, e deixe o telefone longe.",
                  "Ao final de cada bloco, anote o que avançou e o que atrapalhou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que parte do seu trabalho mais importante está sendo empurrada para fora do horário?",
              },
              {
                tipo: "referencias",
                itens: [
                  { autoria: "Newport, C.", ano: 2016, titulo: "Deep Work" },
                ],
              },
            ],
          },
          {
            slug: "acordos-de-disponibilidade",
            titulo: "Acordos de disponibilidade com o time",
            resumo:
              "Como combinar tempos de resposta para que o foco de um não vire atraso para o outro.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Proteger o próprio foco tem um limite: se o time espera resposta imediata, quem fecha as mensagens parece ausente. Por isso a atenção, no trabalho híbrido, é também uma questão coletiva. Sem combinados explícitos, cada pessoa responde o mais rápido possível para não parecer desligada, e todos acabam interrompendo uns aos outros.",
                  "Um acordo de disponibilidade define, para cada canal, o tempo de resposta esperado. Por exemplo: menção direta no canal do time em algumas horas, e-mail no mesmo dia, telefone só para o que não pode esperar. O acordo também nomeia o que é urgente de verdade e como sinalizar. Com isso, ninguém precisa adivinhar.",
                  "Newport observa que, sem clareza sobre o que de fato gera valor, as pessoas tendem a adotar o comportamento mais fácil no momento, e estar sempre conectado costuma ser esse comportamento. Um acordo explícito devolve a escolha ao time. Ele funciona melhor quando é curto, revisado depois de algumas semanas e respeitado também por quem lidera.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Proponha um acordo de canais",
                passos: [
                  "Liste os canais que o time usa e o tempo de resposta que cada pessoa supõe hoje.",
                  "Leve uma proposta curta para a próxima reunião, com tempo esperado por canal e um jeito claro de marcar urgência.",
                  "Marque uma data, daqui a um mês, para revisar o que funcionou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que expectativa de resposta você cobra dos outros sem nunca ter dito em voz alta?",
              },
              {
                tipo: "referencias",
                itens: [
                  { autoria: "Newport, C.", ano: 2016, titulo: "Deep Work" },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "condicoes-para-o-flow",
        titulo: "Condições para entrar em flow",
        aulas: [
          {
            slug: "desafio-e-habilidade",
            titulo: "Desafio e habilidade em equilíbrio",
            resumo:
              "O que faz uma tarefa absorver a atenção por inteiro e como aproximar o dia dessas condições.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "O estado de flow",
                paragrafos: [
                  "Csikszentmihalyi descreveu o flow como um estado de envolvimento completo com uma atividade, em que a atenção se concentra, a noção de tempo muda e a autocrítica fica em segundo plano. Ele encontrou relatos parecidos em atividades muito diferentes, o que sugere que o estado depende mais das condições da tarefa do que do tipo de trabalho.",
                  "Uma dessas condições é o equilíbrio entre desafio e habilidade. Quando o desafio fica muito acima da habilidade, surge ansiedade. Quando fica muito abaixo, surge tédio. O flow aparece numa faixa em que a tarefa exige um pouco mais do que a pessoa está acostumada a dar, mas ainda está ao seu alcance.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Ajustando a tarefa",
                paragrafos: [
                  "Outras condições ajudam: metas claras para o trecho de trabalho e retorno rápido sobre o que está funcionando. Muitas tarefas do dia a dia não têm nenhuma das duas. Chegam vagas, sem fim definido, e o retorno vem semanas depois. Parte do trabalho de quem quer mais foco é redesenhar a tarefa para criar essas condições.",
                  "Na prática, isso pode significar quebrar um projeto grande em entregas de uma manhã, definir o que conta como pronto antes de começar ou buscar um jeito de testar o resultado logo. Para tarefas fáceis demais, vale acrescentar uma restrição, como fazer em menos tempo ou com mais qualidade. Para as difíceis demais, pedir apoio ou dividir.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Calibre uma tarefa da semana",
                passos: [
                  "Escolha uma tarefa que você vem adiando e classifique: está difícil demais ou fácil demais para você agora?",
                  "Ajuste com um dos movimentos da aula: dividir, pedir apoio, acrescentar uma restrição ou definir o que é pronto.",
                  "Execute em um bloco protegido e observe como sua atenção se comportou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que tarefas do seu trabalho você perde a noção do tempo, e o que elas têm em comum?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Csikszentmihalyi, M.",
                    ano: 1990,
                    titulo: "Flow: The Psychology of Optimal Experience",
                  },
                ],
              },
            ],
          },
          {
            slug: "ajustar-o-proprio-trabalho",
            titulo: "Ajustar o próprio trabalho",
            resumo:
              "Pequenas mudanças em tarefas, relações e significado que tornam o trabalho mais seu.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "O desenho formal de um cargo raramente descreve como o trabalho é feito de verdade. Wrzesniewski e Dutton chamaram de job crafting as mudanças que as próprias pessoas fazem no trabalho: no que fazem, com quem interagem e em como entendem o sentido do que fazem. Essas mudanças acontecem o tempo todo, muitas vezes sem que ninguém perceba.",
                  "Há três frentes. Nas tarefas, a pessoa muda o tipo, a quantidade ou o jeito de fazer, por exemplo assumindo mais análise e menos operação. Nas relações, ajusta com quem conversa e como, buscando parceiros que dão energia. No significado, muda a forma de enxergar o próprio papel, ligando uma atividade rotineira a um propósito maior.",
                  "Para a atenção, isso importa porque o foco depende de envolvimento. Uma tarefa sentida como alheia exige esforço constante para não se dispersar. Pequenos ajustes, combinados com a liderança quando afetam outras pessoas, podem aproximar o trabalho do que a pessoa faz bem e considera importante. O cargo continua o mesmo, mas a experiência de fazê-lo muda.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Faça um ajuste pequeno",
                passos: [
                  "Liste as atividades da sua semana e marque as que dão energia e as que drenam.",
                  "Escolha um ajuste possível em uma das três frentes: tarefas, relações ou significado.",
                  "Se o ajuste afetar outras pessoas, converse com sua liderança antes de colocar em prática.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que parte do seu trabalho você faria mesmo se ninguém pedisse?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Wrzesniewski, A. e Dutton, J. E.",
                    ano: 2001,
                    titulo:
                      "Crafting a Job: Revisioning Employees as Active Crafters of Their Work",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "energia-e-recuperacao",
        titulo: "Energia e recuperação",
        aulas: [
          {
            slug: "desligar-depois-do-expediente",
            titulo: "Desligar de verdade depois do expediente",
            resumo:
              "As experiências que ajudam a recuperar energia fora do trabalho e como criar um encerramento.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "No trabalho remoto, o fim do expediente perdeu marcadores físicos. Não há deslocamento, porta do escritório ou mudança de ambiente. O notebook continua na mesa, e o celular continua recebendo mensagens. A atenção de amanhã depende de quanto você consegue se recuperar hoje, e recuperar exige mais do que parar de trabalhar formalmente.",
                  "Sonnentag e Fritz propuseram quatro experiências ligadas à recuperação. Desligamento psicológico, que é parar de pensar no trabalho. Relaxamento, um estado de baixa ativação. Domínio, que vem de atividades desafiadoras fora do trabalho, como aprender algo novo. E controle, a sensação de decidir como usar o próprio tempo livre.",
                  "Das quatro, o desligamento costuma ser o mais difícil para quem trabalha de casa. Ajuda criar um ritual de encerramento: revisar o que ficou pendente, anotar o primeiro passo de amanhã e fechar as ferramentas de trabalho no celular. Quem lidera também influencia, pela hora em que manda mensagens e pelo que espera como resposta fora do horário.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Crie um ritual de encerramento",
                passos: [
                  "Defina um horário de encerramento para cada dia desta semana.",
                  "Nesse horário, anote o que ficou pendente e o primeiro passo de amanhã, e feche as ferramentas de trabalho, inclusive no celular.",
                  "Escolha uma atividade de domínio ou de relaxamento para depois e observe como chega ao dia seguinte.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que, na sua rotina, sinaliza para a sua cabeça que o dia de trabalho acabou?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Sonnentag, S. e Fritz, C.",
                    ano: 2007,
                    titulo:
                      "The Recovery Experience Questionnaire: Development and Validation of a Measure for Assessing Recuperation and Unwinding From Work",
                  },
                ],
              },
            ],
          },
          {
            slug: "registrar-pequenos-avancos",
            titulo: "Registrar pequenos avanços",
            resumo:
              "Por que perceber o próprio progresso sustenta a motivação nos dias fragmentados.",
            duracaoMinutos: 7,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Dias fragmentados deixam uma impressão comum: muito esforço e pouco resultado. Amabile e Kramer analisaram diários de profissionais e encontraram que avançar em um trabalho significativo, mesmo que pouco, estava entre os fatores mais associados a dias bons. Emoção, motivação e percepção do trabalho melhoravam nos dias em que havia progresso.",
                  "O problema é que pequenos avanços passam despercebidos. Eles se perdem entre reuniões e mensagens, e no fim do dia a memória registra mais o que travou do que o que andou. Registrar o progresso corrige essa distorção e devolve a sensação de movimento, o que por sua vez facilita retomar o foco no dia seguinte.",
                  "Para quem lidera, a mesma lógica vale para o time. Remover obstáculos que impedem o avanço e reconhecer passos concretos costuma ter mais efeito do que grandes discursos de motivação. Perguntar o que andou hoje, e o que travou, é uma forma simples de manter o progresso visível para todos.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mantenha um diário de progresso",
                passos: [
                  "No fim de cada dia desta semana, escreva em duas linhas o que avançou em algo que importa para você.",
                  "Anote também o principal obstáculo do dia e quem poderia ajudar a removê-lo.",
                  "Na sexta-feira, releia as anotações e escolha um obstáculo para tratar na semana seguinte.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que avanço recente seu passou sem que nem você mesmo percebesse?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Amabile, T. e Kramer, S.",
                    ano: 2011,
                    titulo: "The Progress Principle",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "conversas-dificeis",
    pilar: "flow",
    titulo: "Conversas difíceis",
    subtitulo:
      "Como preparar, conduzir e sustentar conversas que você preferiria evitar.",
    descricao:
      "Feedback delicado, discordância com a liderança, um colega que ultrapassou um limite: as conversas mais importantes costumam ser as mais adiadas. Este curso oferece uma forma de prepará-las e conduzi-las com clareza, cuidando do resultado e da relação.",
    objetivos: [
      "Preparar uma conversa difícil separando fatos, emoções e identidade",
      "Formular observações e pedidos sem julgamento",
      "Dar e receber feedback com foco na tarefa",
    ],
    modulos: [
      {
        slug: "preparar-a-conversa",
        titulo: "Preparar a conversa",
        aulas: [
          {
            slug: "tres-conversas-em-uma",
            titulo: "As três conversas dentro de uma",
            resumo:
              "O que está em jogo por baixo do assunto principal de uma conversa difícil.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma conversa difícil parece ser sobre um assunto: um prazo perdido, uma promoção negada, um comentário na reunião. Stone, Patton e Heen propõem que, por baixo desse assunto, acontecem três conversas ao mesmo tempo. Reconhecer cada uma delas ajuda a entender por que a conversa trava e onde é possível destravar.",
                  "A primeira é sobre o que aconteceu: quem disse o quê, quem tem razão, de quem é a culpa. A segunda é sobre sentimentos, que costumam ficar fora da conversa, mas aparecem no tom e no que não é dito. A terceira é sobre identidade: o que esta situação diz sobre mim, se sou competente, justo, digno de confiança.",
                  "Na preparação, vale passar por cada uma. No que aconteceu, trocar a pergunta de quem tem razão por como cada um está vendo a situação. Nos sentimentos, nomear o que você sente antes de entrar. Na identidade, perceber o que está ameaçado em você, porque é isso que costuma provocar as reações mais defensivas no meio da conversa.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare uma conversa em três colunas",
                passos: [
                  "Escolha uma conversa que você vem adiando.",
                  "Escreva três colunas: o que aconteceu na sua visão e na visão provável da outra pessoa, o que você sente e o que esta situação ameaça na sua identidade.",
                  "Releia e decida qual ponto precisa ser dito em voz alta e qual só precisava ser reconhecido por você.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que conversa você está evitando porque ela mexe com a imagem que tem de si?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Stone, D., Patton, B. e Heen, S.",
                    ano: 1999,
                    titulo: "Difficult Conversations",
                  },
                ],
              },
            ],
          },
          {
            slug: "intencao-e-impacto",
            titulo: "Separar intenção de impacto",
            resumo:
              "Como falar do efeito de uma ação sem acusar a outra pessoa de má intenção.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Numa conversa difícil, costumamos supor que sabemos o que a outra pessoa quis fazer. Quase sempre, supomos o pior.",
              "Stone, Patton e Heen apontam um erro comum: deduzir a intenção do outro a partir do impacto que a ação teve em nós.",
              "A intenção está na cabeça da outra pessoa. O impacto está em nós. Só um dos dois conhecemos de verdade.",
              "Por isso, vale falar do impacto como experiência sua e tratar a intenção como pergunta, não como acusação.",
              "Quando somos nós os acusados, o erro se inverte: defendemos a boa intenção e ignoramos o efeito que causamos.",
              "Reconhecer o impacto não é admitir má-fé. É mostrar que você ouviu o que a outra pessoa viveu.",
              "Antes da próxima conversa difícil, separe as duas coisas: o que aconteceu com você e o que você ainda não sabe sobre o outro.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quando uma ação nos atinge, a mente completa a história rapidamente: fez de propósito, não se importa, quer me deixar de fora. Stone, Patton e Heen observam que esse salto é um dos principais combustíveis de conversas difíceis. Tratamos como certeza algo que só a outra pessoa sabe, que é a intenção por trás do que fez.",
                  "O impacto, ao contrário, é algo que conhecemos bem, porque aconteceu conosco. Uma forma mais produtiva de abrir a conversa é falar do impacto como experiência própria e tratar a intenção como pergunta. Em vez de “você me desautorizou na frente do cliente”, algo como “quando a proposta foi alterada na reunião, fiquei sem saber como responder; o que aconteceu ali?”.",
                  "O mesmo cuidado vale quando somos nós que causamos o impacto. A reação natural é explicar que não tivemos má intenção, e isso pode soar como se o efeito não importasse. Primeiro reconhecer o que a outra pessoa viveu e só depois explicar a intenção costuma reduzir a tensão e abrir espaço para resolver o problema.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reescreva a frase de abertura",
                passos: [
                  "Pense numa situação recente em que alguém afetou você negativamente no trabalho.",
                  "Escreva a frase que você diria por impulso e, abaixo, uma versão que descreve o impacto em você e faz uma pergunta sobre a intenção.",
                  "Se fizer sentido, use a segunda versão para abrir a conversa ainda nesta semana.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quando alguém se incomoda com algo que você fez, você ouve primeiro o impacto ou defende primeiro a intenção?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Stone, D., Patton, B. e Heen, S.",
                    ano: 1999,
                    titulo: "Difficult Conversations",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "falar-com-clareza",
        titulo: "Falar com clareza",
        aulas: [
          {
            slug: "observacao-antes-de-avaliacao",
            titulo: "Observação antes de avaliação",
            resumo:
              "Como descrever o que aconteceu de um jeito que a outra pessoa consiga ouvir.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Muitas conversas difíceis começam com um rótulo: você é desorganizado, a equipe está desmotivada, esse relatório está fraco. Rosenberg propõe separar observação de avaliação. A observação descreve o que qualquer pessoa presente poderia ter visto ou ouvido. A avaliação é a conclusão que tiramos disso. Misturar as duas costuma provocar defesa antes de qualquer diálogo.",
                  "Compare “você sempre atrasa” com “nas três últimas reuniões de segunda, você entrou depois do horário combinado”. A segunda frase é mais longa, mas é verificável, e a outra pessoa pode responder sobre fatos em vez de se defender de uma acusação. Palavras como sempre, nunca e de novo transformam uma observação em julgamento quase sem que se perceba.",
                  "Rosenberg sugere ainda que, depois da observação, a pessoa diga o que sente e qual necessidade está por trás desse sentimento. Por exemplo: “fico preocupado, porque preciso que o cliente receba a prévia antes de quinta”. Isso dá à outra pessoa um motivo concreto para mudar, ligado a algo que importa, e não apenas a uma crítica.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Troque um rótulo por uma observação",
                passos: [
                  "Lembre-se de uma crítica que você tem guardado sobre alguém do trabalho.",
                  "Escreva a crítica como você pensa nela e, depois, reescreva usando apenas fatos observáveis, com quando e onde aconteceram.",
                  "Acrescente o que você sente e a necessidade por trás, e use essa versão se for levar o assunto adiante.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que rótulo você usa com frequência para descrever alguém, e que fatos ele esconde?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Rosenberg, M. B.",
                    ano: 2003,
                    titulo: "Nonviolent Communication: A Language of Life",
                  },
                ],
              },
            ],
          },
          {
            slug: "pedidos-que-podem-ser-cumpridos",
            titulo: "Pedidos que podem ser cumpridos",
            resumo:
              "A diferença entre reclamar, exigir e fazer um pedido claro, positivo e possível.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma conversa difícil pode terminar com as duas partes concordando que existe um problema e nenhuma delas sabendo o que fazer em seguida. Isso acontece quando ninguém formula um pedido. Rosenberg chama atenção para a diferença entre dizer o que não se quer e dizer o que se quer, de forma concreta e possível de cumprir.",
                  "“Pare de me interromper” é um pedido negativo: diz o que evitar, não o que fazer. Perguntar se a pessoa pode deixar você terminar a apresentação e guardar as perguntas para o fim é um pedido positivo e específico. Também vale distinguir pedido de exigência. Num pedido, a outra pessoa pode dizer não e a conversa continua. Numa exigência, o não vira conflito.",
                  "Um bom pedido costuma responder a três perguntas: o que exatamente, até quando e como saberemos que foi feito. Também ajuda checar se a outra pessoa entendeu, pedindo que diga com as próprias palavras o que combinaram. Parece formal, mas evita a situação comum em que cada um sai da conversa com um acordo diferente na cabeça.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Feche a próxima conversa com um pedido",
                passos: [
                  "Antes de uma conversa difícil desta semana, escreva o pedido que quer fazer em uma frase positiva e específica.",
                  "Inclua o que, até quando e como vocês vão saber que foi feito.",
                  "No fim da conversa, peça que a outra pessoa resuma o combinado com as próprias palavras.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que pedido você vem fazendo em forma de reclamação, sem nunca ter dito com clareza o que quer?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Rosenberg, M. B.",
                    ano: 2003,
                    titulo: "Nonviolent Communication: A Language of Life",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "feedback-que-serve",
        titulo: "Feedback que serve",
        aulas: [
          {
            slug: "feedback-na-tarefa",
            titulo: "Feedback que olha para a tarefa",
            resumo:
              "Por que nem todo feedback melhora o desempenho e como direcionar a atenção para o que pode mudar.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Nem todo feedback ajuda",
                paragrafos: [
                  "É comum supor que mais feedback sempre leva a melhor desempenho. Kluger e DeNisi reuniram um grande conjunto de estudos e encontraram outra coisa: embora o feedback ajude em média, em uma parte relevante dos casos ele piorou o desempenho. O efeito dependia menos da quantidade e mais de para onde o feedback direcionava a atenção de quem recebia.",
                  "Quando o feedback leva a pessoa a pensar em si mesma, na própria competência ou no próprio valor, a atenção sai da tarefa e vai para a autoimagem. Comentários como “você não tem perfil para isso” ou “você é muito bom nisso” tendem a ter esse efeito. Já comentários sobre o que foi feito e o que pode mudar mantêm a atenção onde a melhoria acontece.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Como direcionar",
                paragrafos: [
                  "Na prática, um feedback útil descreve o comportamento ou o resultado observado, compara com o que era esperado e aponta um próximo passo. Ele fala do relatório, da apresentação, da conversa com o cliente, e não da pessoa. Também ajuda que venha perto do momento em que a tarefa aconteceu, enquanto ainda é possível lembrar os detalhes.",
                  "Elogios seguem a mesma lógica. Dizer que alguém é brilhante agrada, mas ensina pouco. Dizer que a forma como organizou os dados por cliente tornou a decisão mais fácil mostra exatamente o que vale repetir. Feedback específico, positivo ou crítico, é o que ajuda a pessoa a saber o que fazer amanhã.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reescreva um feedback para a tarefa",
                passos: [
                  "Escolha um feedback que você precisa dar nesta semana, positivo ou crítico.",
                  "Escreva-o em três partes: o que foi observado, como se compara ao esperado e qual é o próximo passo.",
                  "Releia e retire qualquer frase que fale da pessoa em vez do trabalho.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual feedback que você recebeu mudou de verdade o seu jeito de trabalhar, e o que ele tinha de diferente?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Kluger, A. N. e DeNisi, A.",
                    ano: 1996,
                    titulo:
                      "The Effects of Feedback Interventions on Performance",
                  },
                ],
              },
            ],
          },
          {
            slug: "receber-feedback",
            titulo: "Receber feedback sem se defender",
            resumo:
              "Os gatilhos que levam a rejeitar um feedback e como separá-los do conteúdo.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Dar feedback recebe muita atenção nas empresas. Receber, quase nenhuma. Stone e Heen argumentam que quem recebe é quem decide o que fazer com o que ouviu, e por isso a habilidade de receber pesa tanto quanto a de dar. Eles descrevem três gatilhos que levam a rejeitar um feedback antes de examiná-lo.",
                  "O gatilho da verdade aparece quando o conteúdo parece errado ou injusto. O gatilho da relação aparece quando o problema é quem está falando: com que direito essa pessoa me diz isso? O gatilho da identidade aparece quando o feedback abala a forma como você se vê e provoca uma sensação de ameaça maior do que o assunto justificaria.",
                  "Perceber qual gatilho foi acionado ajuda a separar a reação do conteúdo. Uma pergunta útil é: se esta mesma frase viesse de alguém em quem confio, o que eu faria com ela? Outra é pedir exemplos concretos antes de concordar ou discordar. Receber bem não é aceitar tudo; é entender antes de decidir o que fazer.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Peça um feedback específico",
                passos: [
                  "Escolha uma pessoa que trabalha perto de você e peça um feedback sobre uma única coisa: o que você poderia fazer diferente em uma situação concreta.",
                  "Enquanto ouve, anote qual gatilho foi acionado, se algum, sem responder ainda.",
                  "Agradeça, peça um exemplo e só depois decida o que vai experimentar.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "De quem você tem mais dificuldade de receber feedback, e qual gatilho essa pessoa costuma acionar em você?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Stone, D. e Heen, S.",
                    ano: 2014,
                    titulo: "Thanks for the Feedback",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "sustentar-a-relacao",
        titulo: "Sustentar a relação depois",
        aulas: [
          {
            slug: "seguranca-para-discordar",
            titulo: "Segurança para discordar no dia seguinte",
            resumo:
              "O que acontece depois da conversa difícil e como isso afeta a disposição do time para falar.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma conversa difícil não termina quando a reunião acaba. Nos dias seguintes, a outra pessoa observa como você se comporta: se mudou o tratamento, se comentou o assunto com outros, se a discordância teve consequência. Essas observações decidem se ela vai trazer o próximo problema para você ou vai guardá-lo.",
                  "Edmondson estudou equipes de trabalho e mostrou que a segurança psicológica, entendida como a crença de que o time é um lugar seguro para assumir riscos interpessoais, está associada a comportamentos de aprendizagem: pedir ajuda, admitir erros, buscar feedback, discutir problemas. Uma conversa difícil bem sustentada reforça essa crença. Uma retaliação, mesmo sutil, a enfraquece para todo o time.",
                  "Sustentar a relação pede gestos pequenos e consistentes. Voltar a conversar com a pessoa sobre outros assuntos, sem frieza. Acompanhar o combinado sem transformar cada encontro em cobrança. Reconhecer quando algo mudou. E, se você foi o lado que ouviu a crítica, mostrar o que fez com ela, para que quem falou saiba que valeu a pena.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Retome o contato depois da conversa",
                passos: [
                  "Lembre-se da última conversa difícil que você teve no trabalho.",
                  "Nesta semana, procure a pessoa para um contato curto e neutro, sem retomar o conflito.",
                  "Se houve um combinado, verifique como está andando e reconheça o que já mudou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Depois de uma discordância com você, o que as pessoas do seu time aprendem sobre o custo de discordar?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Edmondson, A. C.",
                    ano: 1999,
                    titulo:
                      "Psychological Safety and Learning Behavior in Work Teams",
                  },
                ],
              },
            ],
          },
          {
            slug: "quando-a-conversa-e-sobre-sobrecarga",
            titulo: "Quando a conversa é sobre sobrecarga",
            resumo:
              "Como conversar sobre excesso de trabalho olhando demandas e recursos, e não só resistência pessoal.",
            duracaoMinutos: 11,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Um problema de desenho, não de caráter",
                paragrafos: [
                  "Uma das conversas mais adiadas no trabalho é a que trata de sobrecarga. Quem está sobrecarregado teme parecer fraco ou pouco comprometido. Quem lidera teme abrir uma conversa que não sabe resolver. Enquanto isso, o desgaste se acumula. Maslach e Leiter descrevem o burnout como uma resposta prolongada a fatores de estresse no trabalho, marcada por exaustão, cinismo e sensação de ineficácia.",
                  "Os mesmos autores apontam que o burnout tem mais relação com o desencontro entre a pessoa e as condições de trabalho do que com fragilidade individual. Carga, autonomia, reconhecimento, relações, justiça e valores são áreas em que esse desencontro aparece. Tratar a sobrecarga como questão de desenho do trabalho, e não de caráter, muda o tom da conversa desde o início.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Demandas e recursos",
                paragrafos: [
                  "O modelo de demandas e recursos, de Bakker e Demerouti, oferece uma linguagem útil para essa conversa. Demandas são os aspectos do trabalho que exigem esforço contínuo, como volume, prazos e conflitos. Recursos são o que ajuda a lidar com elas e a crescer, como autonomia, apoio, feedback e clareza. O desgaste cresce quando as demandas sobem e os recursos não acompanham.",
                  "Com essa linguagem, a conversa deixa de ser sobre aguentar mais e passa a ser sobre que demandas podem ser reduzidas e que recursos podem ser acrescentados. Pode ser repriorizar entregas, combinar autonomia sobre a ordem das tarefas ou garantir apoio num período crítico. Se houver sinais de esgotamento persistente, a conversa também deve abrir caminho para buscar apoio profissional.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare uma conversa sobre carga",
                passos: [
                  "Liste as principais demandas atuais, suas ou de alguém do seu time, e os recursos disponíveis para cada uma.",
                  "Identifique uma demanda que pode ser reduzida e um recurso que pode ser acrescentado.",
                  "Leve essa proposta para a conversa, começando pelo desenho do trabalho e não pelo desempenho da pessoa.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que demanda do seu trabalho você trata como problema pessoal quando, na verdade, é uma questão de desenho?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Maslach, C. e Leiter, M. P.",
                    ano: 2016,
                    titulo:
                      "Understanding the Burnout Experience: Recent Research and Its Implications for Psychiatry",
                  },
                  {
                    autoria: "Bakker, A. B. e Demerouti, E.",
                    ano: 2007,
                    titulo: "The Job Demands-Resources Model: State of the Art",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];
