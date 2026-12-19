import type { CursoSemente } from "./tipos";

export const cursosMastery: readonly CursoSemente[] = [
  {
    slug: "seguranca-psicologica-na-pratica",
    pilar: "mastery",
    titulo: "Segurança psicológica na prática",
    subtitulo:
      "Como criar um time em que as pessoas falam antes que o problema cresça.",
    descricao:
      "Um curso para entender o que é segurança psicológica e como ela aparece, ou falta, no trabalho de todos os dias. Você vai praticar gestos simples de liderança que ajudam o time a perguntar, discordar e admitir erros sem medo de punição.",
    objetivos: [
      "Reconhecer sinais de silêncio e de abertura no time",
      "Conduzir reuniões que convidam todos a contribuir",
      "Responder a más notícias de um jeito que estimule novas conversas",
    ],
    modulos: [
      {
        slug: "o-que-e-seguranca-psicologica",
        titulo: "O que é segurança psicológica",
        aulas: [
          {
            slug: "conceito-e-equivocos",
            titulo: "O que segurança psicológica é, e o que não é",
            resumo:
              "Uma definição clara do conceito e dos equívocos mais comuns sobre ele.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Segurança psicológica é a crença compartilhada, dentro de um time, de que é possível correr riscos interpessoais sem sofrer consequências por isso. Risco interpessoal é fazer uma pergunta que pode soar ingênua, admitir que não entendeu, apontar um erro de alguém mais experiente ou sugerir algo que ainda não está pronto. Quando essa crença existe, as pessoas falam mais cedo. Quando ela falta, calam e esperam.",
                  "O conceito costuma ser confundido com gentileza, conforto ou ausência de conflito. Não é nada disso. Um time seguro discorda com frequência, às vezes de forma acalorada, porque as pessoas confiam que a discordância será tratada como contribuição. Também não significa baixar a exigência: segurança psicológica diz respeito ao clima para falar, não ao nível de cobrança sobre resultados.",
                  "Outro equívoco é tratar o tema como traço de personalidade. Pessoas extrovertidas também se calam quando percebem que falar custa caro, e pessoas reservadas falam bastante quando o ambiente permite. Por ser uma crença do grupo, ela varia de um time para outro dentro da mesma empresa e pode mudar em poucas semanas, para melhor ou para pior, conforme o comportamento de quem lidera.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Observe uma reunião com outros olhos",
                passos: [
                  "Escolha uma reunião recorrente desta semana e apenas observe quem fala, quem pergunta e quem fica em silêncio.",
                  "Anote um momento em que alguém poderia ter discordado ou perguntado e não o fez.",
                  "Ao final da semana, compare suas anotações com a ideia de risco interpessoal desta aula.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em qual situação recente você deixou de dizer algo no trabalho, e o que pesou nessa decisão?",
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
            slug: "por-que-times-seguros-aprendem",
            titulo: "Por que times seguros aprendem mais",
            resumo:
              "Como a segurança psicológica se liga ao comportamento de aprendizagem de um time.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Times aprendem quando as pessoas perguntam, pedem ajuda, testam ideias e falam sobre erros.",
              "Esses comportamentos têm um custo social: quem pergunta pode parecer despreparado, quem aponta um erro pode parecer difícil.",
              "Onde esse custo parece alto, as pessoas escolhem o silêncio, e o time perde informação que já tinha.",
              "A segurança psicológica reduz esse custo e libera o comportamento de aprendizagem.",
              "Times assim costumam relatar mais problemas, não porque erram mais, mas porque escondem menos.",
              "A forma como o grupo trabalha junto pesa tanto quanto o talento de quem está nele.",
              "Na prática, o primeiro passo é tornar o aprendizado uma parte explícita do trabalho do time.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Aprender em equipe exige comportamentos visíveis: perguntar, pedir ajuda, buscar opiniões diferentes, experimentar e conversar abertamente sobre o que deu errado. Cada um deles expõe quem o pratica. Quem pergunta revela o que não sabe. Quem aponta uma falha corre o risco de parecer crítico demais. Por isso, esses comportamentos não acontecem só porque são úteis; acontecem quando parecem seguros.",
                  "Quando o clima é de cautela, o time continua trabalhando, mas a informação circula menos. Problemas pequenos chegam tarde, dúvidas viram retrabalho e ideias ficam guardadas até alguém ter certeza absoluta. Do lado de fora, isso parece eficiência e disciplina. Na prática, o grupo está deixando de usar o que as próprias pessoas já sabem.",
                  "A segurança psicológica funciona como condição para esse aprendizado, não como objetivo em si. Ela não garante bons resultados, mas aumenta a chance de que o time perceba cedo o que precisa ajustar. Relatos de empresas que analisaram seus próprios times reforçam a mesma ideia: a forma como as pessoas trabalham juntas pesa tanto quanto o talento individual de cada uma.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Abra espaço para uma dúvida",
                passos: [
                  "Na próxima conversa com o time, diga em voz alta uma dúvida real que você tem sobre o trabalho em andamento.",
                  "Pergunte o que os outros enxergam que você talvez não esteja vendo.",
                  "Agradeça cada resposta antes de comentar o conteúdo dela.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que informação importante o seu time provavelmente já tem, mas ainda não chegou até você?",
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
                  {
                    autoria: "Duhigg, C.",
                    ano: 2016,
                    titulo:
                      "What Google Learned From Its Quest to Build the Perfect Team",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "sinais-no-dia-a-dia",
        titulo: "Sinais no dia a dia",
        aulas: [
          {
            slug: "o-silencio-do-time",
            titulo: "Como reconhecer o silêncio de um time",
            resumo:
              "Os sinais discretos de que as pessoas estão evitando falar.",
            duracaoMinutos: 7,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "O silêncio raramente se apresenta como problema. Ele aparece como reuniões rápidas, concordância geral e poucas perguntas. Um gestor ocupado pode até interpretar esse quadro como sinal de alinhamento. Vale desconfiar quando as decisões passam sem nenhuma objeção, quando as dúvidas surgem só em conversas paralelas depois da reunião ou quando os problemas aparecem quase sempre na última hora.",
                  "Outro sinal é a distância entre o que se diz em grupo e o que se diz em particular. Se as pessoas só compartilham preocupações a sós com você, ou com colegas de confiança, o canal coletivo está pouco seguro. O mesmo vale quando más notícias chegam sempre suavizadas, com tanto contexto e cuidado que o problema principal quase desaparece.",
                  "Esses sinais não indicam má vontade. Em geral, refletem um cálculo razoável: as pessoas avaliam o que aconteceu com quem falou antes e agem de acordo. Por isso, o diagnóstico começa olhando para o próprio ambiente, e não para a coragem individual de cada um. A pergunta útil é o que, no jeito como o time funciona, torna o silêncio a escolha mais sensata.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mapeie onde as dúvidas aparecem",
                passos: [
                  "Durante esta semana, anote cada vez que uma preocupação importante chegar até você fora do canal coletivo.",
                  "Para cada uma, registre por que ela não foi dita na reunião, se souber.",
                  "Leve um desses temas para o grupo e peça opiniões antes de dar a sua.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que as pessoas do seu time viram acontecer com quem trouxe más notícias no passado?",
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
            slug: "reunioes-que-convidam-a-falar",
            titulo: "Reuniões que convidam a falar",
            resumo:
              "Pequenos ajustes de condução que aumentam a participação real.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Antes da reunião",
                paragrafos: [
                  "Boa parte da participação se define antes de alguém abrir a boca. Uma pauta enviada com antecedência dá tempo para quem pensa melhor por escrito. Deixar claro o que já está decidido e o que ainda está em aberto evita que as pessoas gastem energia tentando adivinhar se a opinião delas ainda conta. Clareza sobre o objetivo é, por si só, um convite.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Durante a reunião",
                paragrafos: [
                  "Quem lidera tende a falar primeiro, e a primeira opinião costuma ancorar as seguintes. Inverter essa ordem ajuda: peça contribuições antes de dar a sua visão, ou recolha ideias por escrito antes da discussão. Perguntas abertas, como “o que pode dar errado neste plano?”, funcionam melhor do que perguntar se alguém tem objeção, o que convida a um não automático.",
                  "Preste atenção também ao que acontece quando alguém fala. Interrupções, olhares para o relógio ou respostas imediatas que defendem o plano original ensinam ao grupo que discordar não vale a pena. Uma reação simples, como pedir que a pessoa explique mais ou anotar o ponto levantado, mostra que a contribuição foi ouvida, mesmo que a decisão final seja outra.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Fale por último na próxima reunião",
                passos: [
                  "Escolha uma decisão em aberto e envie a pergunta ao grupo um dia antes.",
                  "Na reunião, peça que cada pessoa compartilhe sua visão antes de você dizer a sua.",
                  "Registre os pontos de discordância e diga o que fará com eles.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Nas reuniões que você conduz, quanto do tempo é ocupado pela sua própria voz?",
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
        ],
      },
      {
        slug: "o-papel-de-quem-lidera",
        titulo: "O papel de quem lidera",
        aulas: [
          {
            slug: "enquadrar-o-trabalho-como-aprendizado",
            titulo: "Enquadrar o trabalho como aprendizado",
            resumo:
              "Como apresentar desafios de forma que falar sobre incertezas pareça natural.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A forma como um trabalho é apresentado muda o que as pessoas acham apropriado dizer. Se um projeto é descrito como simples execução de um plano já conhecido, levantar dúvidas parece sinal de despreparo. Se é descrito como algo novo, com partes que ninguém domina ainda, as perguntas passam a ser parte do trabalho. Esse enquadramento é uma das ferramentas mais baratas de quem lidera.",
                  "Enquadrar bem não é dramatizar a incerteza nem fingir que tudo é experimento. É dizer com honestidade o que se sabe, o que não se sabe e onde o time vai precisar de olhos atentos. Frases como “ainda não temos resposta para isso” ou “preciso que vocês me avisem cedo se algo parecer estranho” tornam explícito que a informação de cada um é necessária.",
                  "Também ajuda reconhecer a própria falibilidade em voz alta. Quando quem lidera admite que pode estar errado e pede para ser corrigido, reduz a distância de poder que costuma silenciar as pessoas. Não se trata de se diminuir, mas de mostrar que a autoridade formal não substitui o conhecimento espalhado pelo time, muitas vezes nas pessoas mais próximas do problema.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reapresente um projeto em andamento",
                passos: [
                  "Escolha um projeto atual e liste o que o time sabe, o que não sabe e onde o risco é maior.",
                  "Compartilhe essa lista com o grupo e diga explicitamente que espera ouvir sobre problemas cedo.",
                  "Combine um momento fixo da semana para revisar o que mudou nessa lista.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que parte do seu trabalho atual você apresenta como mais certa do que ela realmente é?",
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
            slug: "responder-bem-quando-alguem-fala",
            titulo: "Responder bem quando alguém fala",
            resumo:
              "O que dizer e fazer quando alguém traz um erro, uma dúvida ou uma discordância.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A segurança de um time se constrói ou se desfaz nos segundos seguintes a uma fala difícil. Quando alguém admite um erro ou aponta um risco, todos observam a reação de quem lidera. Uma resposta irritada, mesmo discreta, ensina mais do que qualquer discurso sobre portas abertas. Uma resposta cuidadosa, repetida ao longo do tempo, ensina o contrário.",
                  "Uma boa resposta costuma ter três partes. Primeiro, reconhecer o gesto: agradecer por trazer o assunto, sem ironia. Depois, olhar para frente: entender o que aconteceu e o que precisa ser feito agora, em vez de procurar culpados. Por fim, quando cabível, separar o comportamento que merece reconhecimento, que é falar, do resultado que precisa ser corrigido.",
                  "Isso não significa aceitar qualquer coisa. Violações deliberadas de regras ou descuido repetido continuam exigindo consequência, e o time percebe quando elas são ignoradas. A diferença está em reservar a sanção para esses casos e tratar a maioria dos erros, que nasce de incerteza, complexidade ou falta de informação, como material de aprendizado para o grupo inteiro.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare sua primeira frase",
                passos: [
                  "Escreva uma frase curta de agradecimento que você possa usar quando alguém trouxer um problema.",
                  "Na próxima vez que isso acontecer, comece por essa frase antes de qualquer pergunta.",
                  "Depois da conversa, anote como a pessoa reagiu e se ela voltou a trazer assuntos.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual é a sua primeira reação, no corpo e nas palavras, quando recebe uma má notícia?",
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
        ],
      },
      {
        slug: "sustentar-sob-pressao",
        titulo: "Sustentar sob pressão",
        aulas: [
          {
            slug: "seguranca-e-exigencia",
            titulo: "Segurança e exigência ao mesmo tempo",
            resumo:
              "Por que um clima seguro e padrões altos se reforçam em vez de competir.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma preocupação comum é que segurança psicológica deixe o time acomodado. A dúvida faz sentido quando se confunde segurança com tolerância a qualquer resultado. Uma forma mais útil de pensar é cruzar duas dimensões: o quanto é seguro falar e o quanto o padrão de desempenho é alto. As duas são independentes, e cada combinação produz um ambiente diferente.",
                  "Com pouca segurança e pouca exigência, as pessoas se desligam. Com muita segurança e pouca exigência, o clima é agradável, mas o time pode se acomodar. Com muita exigência e pouca segurança, as pessoas trabalham com ansiedade e escondem problemas para não decepcionar. É a combinação de padrões altos com segurança alta que cria a zona em que aprender e entregar andam juntos.",
                  "Sob pressão, a tentação é aumentar a cobrança e esquecer o clima. Prazos apertados, metas revistas e cortes de orçamento tornam o silêncio mais provável justamente quando o time mais precisa de informação rápida. Nesses períodos, vale manter os rituais que convidam a falar, ser explícito sobre o que é inegociável e lembrar que o alerta precoce é parte do padrão de excelência.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Diga o padrão e o convite juntos",
                passos: [
                  "Escolha uma entrega importante das próximas semanas e escreva o padrão de qualidade esperado.",
                  "Ao comunicar esse padrão ao time, acrescente como e quando você quer ser avisado sobre riscos.",
                  "Na revisão da entrega, pergunte primeiro o que quase ficou sem ser dito ao longo do caminho.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "No seu time hoje, o que pesa mais: o medo de errar ou a falta de clareza sobre o que é esperado?",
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
            slug: "conversar-sobre-como-o-time-trabalha",
            titulo: "Conversar sobre como o time trabalha",
            resumo:
              "Como criar um momento regular para revisar o clima sem transformá-lo em formalidade.",
            duracaoMinutos: 7,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Segurança psicológica não se instala com um único gesto. Ela se mantém quando o time tem oportunidades regulares de olhar para a própria forma de trabalhar, e não apenas para o que entregou. Um espaço curto e frequente, separado da discussão de tarefas, permite falar sobre como as decisões estão sendo tomadas, quem está sobrecarregado e o que tem ficado sem ser dito.",
                  "O risco desses espaços é virar ritual vazio, com as mesmas respostas genéricas todas as vezes. Perguntas concretas ajudam a evitar isso: o que tornou difícil falar nesta semana, que decisão tomamos rápido demais, que assunto evitamos. Também ajuda variar o formato, alternando conversa aberta, rodadas individuais e respostas anônimas por escrito quando o tema é mais sensível.",
                  "O que mais sustenta esses momentos é o que acontece depois deles. Se as pessoas levantam questões e nada muda, aprendem que a conversa é decorativa. Escolher uma ou duas mudanças pequenas por vez, dizer quem cuida de cada uma e voltar ao assunto na conversa seguinte mostra que falar sobre o clima produz efeito real no dia a dia.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Teste uma conversa de quinze minutos",
                passos: [
                  "Reserve quinze minutos no fim de uma reunião semanal para falar só sobre como o time trabalhou.",
                  "Faça uma única pergunta concreta e deixe cada pessoa responder antes de comentar.",
                  "Escolha com o grupo uma mudança pequena para a próxima semana e diga quem acompanha.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quando foi a última vez que seu time conversou sobre a forma de trabalhar, e não só sobre o trabalho?",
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
        ],
      },
    ],
  },
  {
    slug: "feedback-erro-e-aprendizagem",
    pilar: "mastery",
    titulo: "Feedback, erro e aprendizagem",
    subtitulo:
      "Como dar, receber e usar feedback e erros para o time melhorar de verdade.",
    descricao:
      "Feedback e erro são duas das principais fontes de aprendizado no trabalho, e também duas das mais mal aproveitadas. Neste curso, você vai praticar formas de dar e receber feedback útil e de transformar falhas em conhecimento para o time.",
    objetivos: [
      "Formular feedback centrado na tarefa e no comportamento",
      "Receber críticas sem se defender de imediato",
      "Diferenciar tipos de erro e escolher a resposta adequada a cada um",
    ],
    modulos: [
      {
        slug: "como-o-feedback-funciona",
        titulo: "Como o feedback funciona",
        aulas: [
          {
            slug: "nem-todo-feedback-ajuda",
            titulo: "Nem todo feedback melhora o desempenho",
            resumo:
              "Por que algumas formas de feedback ajudam e outras atrapalham.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "É comum tratar feedback como algo sempre positivo: quanto mais, melhor. A pesquisa sobre intervenções de feedback mostra um quadro mais complicado. Em muitos casos, o feedback melhora o desempenho. Em uma parte considerável deles, não faz diferença, e em outra parte chega a piorar o resultado. O efeito depende menos da intenção de quem dá e mais de para onde o feedback leva a atenção.",
                  "Quando a mensagem aponta para a tarefa, como o que foi feito, o que faltou e como chegar lá, a atenção da pessoa vai para o trabalho. Quando aponta para a própria pessoa, como competência, valor ou comparação com colegas, a atenção se desloca para a autoimagem. Nesse momento, o esforço passa a ser proteger a reputação, e não melhorar a entrega.",
                  "Isso ajuda a explicar por que elogios vagos e críticas genéricas rendem tão pouco. Frases como “você é ótimo” ou “você precisa melhorar” não dizem o que repetir nem o que mudar. O feedback útil é específico, ligado a um objetivo que a pessoa reconhece e oferecido perto do momento em que o trabalho aconteceu, enquanto ainda é possível agir sobre ele.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Revise o último feedback que você deu",
                passos: [
                  "Lembre-se de um feedback que você deu recentemente e escreva como ele foi formulado.",
                  "Marque as partes que falam da tarefa e as que falam da pessoa.",
                  "Reescreva a mensagem focando só no trabalho e use essa versão na próxima oportunidade.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que feedback você recebeu e que realmente mudou o seu trabalho, e o que ele tinha de diferente?",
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
            slug: "feedback-sobre-a-tarefa",
            titulo: "Feedback sobre a tarefa, não sobre a pessoa",
            resumo:
              "Como manter o feedback focado no trabalho e no próximo passo.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Feedback pode ajudar, não fazer diferença ou até piorar o desempenho. O que decide é para onde ele leva a atenção.",
              "Quando fala da tarefa, a pessoa pensa no trabalho. Quando fala da pessoa, ela passa a pensar em si mesma.",
              "Comparações com colegas e julgamentos sobre talento costumam deslocar a atenção para a autoimagem.",
              "Um feedback útil descreve o que foi observado, liga isso a um objetivo e aponta o próximo passo.",
              "Quanto mais perto do momento do trabalho, mais fácil é agir sobre o que foi dito.",
              "Antes de falar, pergunte a si mesmo se a frase ajuda a pessoa a fazer melhor amanhã.",
              "Nesta semana, experimente trocar um julgamento por uma descrição concreta do que você viu.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma forma prática de manter o feedback na tarefa é organizar a conversa em torno de três perguntas: para onde estamos indo, como está o trabalho agora e qual é o próximo passo. A primeira lembra o objetivo. A segunda descreve a situação com fatos observáveis. A terceira transforma a conversa em ação. Juntas, deixam pouco espaço para julgamentos sobre a pessoa.",
                  "Descrever com fatos observáveis exige disciplina. Em vez de dizer que a apresentação foi confusa, diga que os números do terceiro slide não batiam com os do relatório e que duas pessoas perguntaram sobre isso. A descrição pode ser verificada, discutida e corrigida. O rótulo, por outro lado, convida a pessoa a se defender ou a concordar sem entender o que mudar.",
                  "O mesmo cuidado vale para o reconhecimento. Elogiar a estratégia usada, e não um talento supostamente fixo, mantém a atenção no que pode ser repetido. Dizer que a análise antecipou uma objeção importante do cliente é mais útil do que dizer que alguém é brilhante, porque mostra exatamente o que funcionou e por quê.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Use as três perguntas",
                passos: [
                  "Escolha uma conversa de feedback que você precisa ter nesta semana.",
                  "Antes dela, escreva uma frase para cada pergunta: objetivo, situação atual e próximo passo.",
                  "Durante a conversa, troque qualquer rótulo que surgir por um fato observado.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que rótulos você costuma usar para descrever o trabalho dos outros, e o que eles escondem?",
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
        ],
      },
      {
        slug: "dar-feedback",
        titulo: "Dar feedback",
        aulas: [
          {
            slug: "observar-nomear-e-pedir",
            titulo: "Observar, nomear e pedir",
            resumo:
              "Uma estrutura simples para falar de algo difícil sem acusar.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Uma das maneiras mais comuns de transformar feedback em conflito é misturar observação com avaliação. Dizer que alguém sempre atrasa os relatórios já contém um julgamento e um exagero. Dizer que os dois últimos relatórios chegaram depois do prazo combinado é uma observação. A segunda frase é menos fácil de contestar e mais fácil de transformar em conversa sobre o que fazer.",
                  "A comunicação não violenta propõe uma sequência útil: descrever o que foi observado, dizer como aquilo afetou você, explicar qual necessidade está em jogo e fazer um pedido claro. No trabalho, a necessidade costuma ser algo como previsibilidade, qualidade ou tempo para revisar. Nomear isso muda o tom, porque a conversa deixa de ser sobre falhas de caráter e passa a ser sobre o que cada um precisa.",
                  "O pedido é a parte mais esquecida. Muita gente descreve o problema e espera que o outro adivinhe a solução. Um bom pedido é concreto, possível e formulado no positivo: o que você gostaria que acontecesse, e não apenas o que quer evitar. Também deixa espaço para a outra pessoa dizer não ou propor outra forma, o que diferencia um pedido de uma ordem disfarçada.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Escreva antes de falar",
                passos: [
                  "Escolha uma situação que incomoda você no trabalho e que ainda não foi conversada.",
                  "Escreva uma frase para cada parte: observação, efeito em você, necessidade e pedido.",
                  "Leia em voz alta, retire qualquer adjetivo sobre a pessoa e só então marque a conversa.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que necessidade sua está por trás do incômodo que você mais repete no trabalho?",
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
            slug: "conversas-dificeis-em-tres-camadas",
            titulo: "Conversas difíceis em três camadas",
            resumo:
              "O que realmente está em jogo quando uma conversa de feedback fica tensa.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "As três conversas",
                paragrafos: [
                  "Conversas difíceis parecem ser sobre um único assunto, mas costumam envolver três ao mesmo tempo. Há a conversa sobre o que aconteceu, em que cada pessoa tem sua versão dos fatos e das intenções. Há a conversa sobre sentimentos, quase sempre presente mesmo quando ninguém fala dela. E há a conversa sobre identidade, ligada ao que aquela situação diz sobre quem somos.",
                  "Na camada do que aconteceu, o erro mais comum é discutir quem está certo. É mais útil explorar como cada um chegou à sua história, separar intenção de impacto e trocar a busca por culpa pela pergunta sobre como cada parte contribuiu para a situação. Isso não elimina a responsabilidade, mas abre espaço para entender o problema por inteiro.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Sentimentos e identidade",
                paragrafos: [
                  "Os sentimentos que não são nomeados tendem a vazar no tom, na escolha das palavras ou no silêncio. Reconhecê-los, de forma breve e sem drama, costuma acalmar a conversa. Já a camada de identidade explica por que algumas críticas doem tanto: elas parecem ameaçar a imagem de pessoa competente ou justa. Lembrar que ninguém é só competente ou só falho ajuda a ouvir com menos defesa.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare as três camadas",
                passos: [
                  "Pense em uma conversa difícil que você vem adiando.",
                  "Escreva sua versão do que aconteceu, os sentimentos envolvidos e o que a situação mexe na sua identidade.",
                  "Imagine como a outra pessoa vê cada camada e comece a conversa com uma pergunta sobre a visão dela.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual crítica sobre o seu trabalho seria mais difícil de ouvir, e por que ela toca em quem você acha que é?",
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
        slug: "receber-feedback",
        titulo: "Receber feedback",
        aulas: [
          {
            slug: "por-que-e-dificil-ouvir-criticas",
            titulo: "Por que é difícil ouvir críticas",
            resumo:
              "Os gatilhos que fazem a gente rejeitar um feedback antes de entendê-lo.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Receber feedback costuma ser mais difícil do que dar. Mesmo quando queremos melhorar, também queremos ser aceitos como somos, e as duas vontades entram em choque no momento da crítica. Por isso, a reação imediata muitas vezes é procurar o erro em quem falou, no momento escolhido ou na forma usada, antes de considerar se há algo útil na mensagem.",
                  "Três tipos de gatilho aparecem com frequência. O gatilho da verdade surge quando o conteúdo parece errado ou injusto. O gatilho da relação surge quando o problema é quem está falando, por exemplo alguém em quem não confiamos. O gatilho de identidade surge quando a crítica abala a imagem que temos de nós mesmos. Reconhecer qual deles foi acionado já reduz a força da reação.",
                  "Separar o que é dito de quem diz é uma das práticas mais úteis. Um colega com quem você tem atrito pode, ainda assim, ter notado algo verdadeiro. Também ajuda tratar a primeira reação como informação e não como resposta: em vez de rebater, peça um exemplo, pergunte o que a pessoa viu e deixe a decisão sobre o que fazer para depois.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Nomeie o gatilho",
                passos: [
                  "Na próxima vez que receber uma crítica, perceba a primeira reação sem responder de imediato.",
                  "Mais tarde, anote se foi um gatilho de verdade, de relação ou de identidade.",
                  "Volte à pessoa com uma pergunta que ajude a entender melhor o que ela observou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "De quem você tem mais dificuldade de ouvir críticas, e o que isso diz sobre a relação, e não sobre o conteúdo?",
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
          {
            slug: "tratar-a-critica-como-informacao",
            titulo: "Tratar a crítica como informação",
            resumo:
              "Como a forma de enxergar a própria capacidade muda o uso do feedback.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A maneira como uma pessoa entende a própria capacidade influencia como ela lida com críticas. Quem vê habilidade como algo fixo tende a ler cada feedback como veredito sobre o que é. Quem vê habilidade como algo que se desenvolve tende a ler o mesmo feedback como pista sobre o que praticar. A crítica é igual; o uso que se faz dela é bem diferente.",
                  "Essas crenças não são traços permanentes nem rótulos para classificar colegas. A mesma pessoa pode encarar com tranquilidade críticas sobre uma área em que se sente aprendiz e reagir com defesa quando o comentário atinge algo que considera parte da sua identidade profissional. Perceber em quais temas isso acontece com você é mais útil do que se definir de um jeito ou de outro.",
                  "Uma prática simples é pedir feedback de forma específica e voltada para o futuro. Perguntas amplas, como “você tem algum comentário?”, costumam gerar respostas vagas e educadas. Perguntas como “qual é uma coisa que eu poderia fazer diferente na próxima apresentação?” reduzem o peso do julgamento e aumentam a chance de ouvir algo concreto, que dá para testar na semana seguinte.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Peça uma única sugestão",
                passos: [
                  "Escolha uma entrega recente e uma pessoa que acompanhou o trabalho de perto.",
                  "Pergunte qual é uma coisa que você poderia fazer diferente na próxima vez.",
                  "Agradeça, escolha o que testar e conte à pessoa, depois, o que aconteceu.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que área do seu trabalho você ainda se trata como aprendiz, e em qual já não se permite ser?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Dweck, C. S.",
                    ano: 2006,
                    titulo: "Mindset: The New Psychology of Success",
                  },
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
        slug: "aprender-com-o-erro",
        titulo: "Aprender com o erro",
        aulas: [
          {
            slug: "erros-diferentes-respostas-diferentes",
            titulo: "Erros diferentes pedem respostas diferentes",
            resumo:
              "Como distinguir falhas evitáveis, complexas e fruto de experimentos.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Tratar todo erro da mesma forma é um dos jeitos mais rápidos de desperdiçar aprendizado. Algumas falhas acontecem em trabalhos rotineiros, por desatenção ou desvio de um processo conhecido. Outras surgem em sistemas complexos, da combinação de vários fatores que, isolados, pareciam inofensivos. E há falhas que resultam de experimentos deliberados em território novo, em que não havia como saber o resultado antes de tentar.",
                  "Cada tipo pede uma resposta diferente. Falhas evitáveis em trabalho rotineiro pedem melhoria de processo, listas de verificação e atenção a sinais de cansaço ou sobrecarga. Falhas complexas pedem investigação cuidadosa das causas e conversas abertas sobre sinais que foram ignorados. Falhas em experimentos bem desenhados pedem análise rápida do que se aprendeu e, muitas vezes, reconhecimento por ter tentado.",
                  "O obstáculo não é só técnico. Organizações tendem a esconder falhas porque elas ameaçam reputações, e as pessoas aprendem cedo que admitir erro tem custo. Para aprender com elas, é preciso criar condições para que sejam identificadas, discutidas e analisadas sem que a conversa vire busca por culpados. Sem essa base, até os melhores métodos de análise recebem informação incompleta.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Classifique um erro recente",
                passos: [
                  "Escolha uma falha recente do seu time, grande ou pequena.",
                  "Discuta com quem esteve envolvido se ela foi evitável, complexa ou fruto de um experimento.",
                  "Defina uma resposta coerente com o tipo identificado e combine quem cuida dela.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que tipo de erro a sua área tende a punir, e que tipo ela tende a ignorar?",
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
          {
            slug: "errar-pequeno-para-aprender-cedo",
            titulo: "Errar pequeno para aprender cedo",
            resumo:
              "Por que pequenas perdas planejadas ensinam mais do que longas sequências de acertos.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Longas sequências de sucesso trazem um risco discreto: reforçam a confiança no jeito atual de trabalhar e reduzem a busca por alternativas. Times que só acertam tendem a repetir o que funcionou, mesmo quando o contexto muda. Pequenas falhas, ao contrário, chamam atenção para o que não se sabia e estimulam a experimentação, desde que sejam limitadas e aconteçam quando ainda há margem para corrigir.",
                  "Isso não é elogio ao erro em si. Uma falha útil para aprender tem algumas características: resulta de uma ação pensada, tem consequências pequenas o bastante para serem absorvidas, acontece rápido o suficiente para que a causa ainda esteja clara e envolve um tema que o time conhece o bastante para interpretar o resultado. Falhas grandes demais costumam gerar defesa, e não aprendizado.",
                  "Na prática, isso significa desenhar o trabalho para errar pequeno e cedo. Um piloto com poucos clientes, um protótipo mostrado antes de estar pronto ou uma mudança testada em uma única equipe são formas de expor hipóteses ao mundo real enquanto o custo ainda é baixo. O ponto principal é decidir antes o que se quer aprender com o teste.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Desenhe um teste pequeno",
                passos: [
                  "Escolha uma decisão do seu trabalho que hoje se apoia mais em suposição do que em evidência.",
                  "Defina um teste de no máximo duas semanas, com custo baixo, e escreva o que espera aprender.",
                  "Ao final, compartilhe com o time o resultado, inclusive se a hipótese estiver errada.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Qual foi a última vez que você mudou de ideia por causa de um teste que deu errado?",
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
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "accountability-sem-medo",
    pilar: "mastery",
    titulo: "Accountability sem medo",
    subtitulo:
      "Como assumir e cobrar compromissos sem transformar o time em tribunal.",
    descricao:
      "Accountability é a disposição de responder pelo que foi combinado, e não a busca por alguém para culpar. Neste curso, você vai praticar formas de criar compromissos claros, acompanhar o andamento e conversar sobre o que não saiu como esperado.",
    objetivos: [
      "Diferenciar responsabilização de punição",
      "Construir combinados com dono, prazo e critério claros",
      "Conduzir conversas sobre compromissos não cumpridos com foco no aprendizado",
    ],
    modulos: [
      {
        slug: "o-que-e-accountability",
        titulo: "O que é accountability",
        aulas: [
          {
            slug: "accountability-nao-e-punicao",
            titulo: "Accountability não é punição",
            resumo:
              "Uma definição prática de responder pelo combinado, separada da ideia de culpa.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Em muitas empresas, accountability virou sinônimo de achar culpados. A palavra aparece quando algo deu errado e alguém precisa responder por isso. Esse uso estreito cria um efeito previsível: as pessoas passam a evitar compromissos claros, porque um compromisso claro é também um alvo claro. O resultado é um time em que todos participam de tudo e ninguém responde por nada.",
                  "Uma definição mais útil é a expectativa de que você pode ser chamado a explicar suas decisões e ações para alguém. Ela vale antes do resultado, e não só depois. Saber que vai precisar justificar uma escolha muda a forma como a escolha é feita: a pessoa considera mais alternativas, busca informação e pensa nas objeções que podem surgir.",
                  "Essa expectativa nem sempre produz bons efeitos. Quando a pessoa sabe de antemão o que o interlocutor quer ouvir, tende a ajustar a decisão para agradá-lo. Quando é cobrada só depois de se comprometer publicamente com uma posição, tende a defendê-la em vez de revê-la. Accountability funciona melhor quando o foco está no processo de decisão e quem avalia está aberto a mais de uma resposta.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mude a pergunta da próxima cobrança",
                passos: [
                  "Pense em uma entrega que você vai acompanhar nesta semana.",
                  "Em vez de perguntar apenas se está pronta, pergunte como a pessoa está definindo as prioridades dela.",
                  "Ouça a explicação até o fim antes de dar a sua opinião.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quando você precisa prestar contas a alguém, o que tende a fazer: pensar melhor ou se proteger?",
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
          {
            slug: "prestar-contas-muda-o-pensamento",
            titulo: "Como prestar contas muda o pensamento",
            resumo:
              "O que acontece com nossas decisões quando sabemos que vamos ter de explicá-las.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Saber que vamos precisar explicar uma decisão muda a forma como decidimos.",
              "Quando a cobrança vem antes e quem avalia está aberto, tendemos a pensar com mais cuidado e a considerar alternativas.",
              "Quando sabemos o que o outro quer ouvir, tendemos a decidir para agradar, e não para acertar.",
              "Quando a cobrança chega depois de nos comprometermos, tendemos a defender a escolha em vez de revê-la.",
              "Por isso, accountability não é só cobrar resultado. É desenhar como e quando as decisões serão explicadas.",
              "Para quem lidera, a pergunta útil é “como você chegou a essa decisão?”, feita cedo e com curiosidade real.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Responder por uma decisão desperta, ao mesmo tempo, o desejo de acertar e o desejo de ser bem avaliado. Quando o ambiente favorece o primeiro, a cobrança melhora o raciocínio. Quando favorece o segundo, a cobrança produz decisões defensivas, justificativas elaboradas e uma tendência a escolher o caminho mais fácil de explicar, e não necessariamente o melhor.",
                  "Três condições ajudam a puxar para o lado certo. A primeira é o momento: discutir o raciocínio antes da decisão final, e não só na avaliação do resultado. A segunda é a abertura de quem pergunta, que precisa mostrar interesse genuíno pelo caminho escolhido. A terceira é a atenção ao processo, valorizando a qualidade da análise mesmo quando o resultado não sai como o esperado.",
                  "Para quem lidera, isso tem consequência direta. Se as únicas conversas sobre decisões acontecem quando algo deu errado, o time aprende que prestar contas é sinônimo de se defender. Se as conversas acontecem também ao longo do caminho, em tom de curiosidade, prestar contas passa a ser uma forma de pensar junto, e o time chega às revisões com menos medo e mais informação.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Converse sobre uma decisão antes do resultado",
                passos: [
                  "Escolha uma decisão importante que alguém do time vai tomar nos próximos dias.",
                  "Marque uma conversa curta para ouvir o raciocínio antes da escolha final, sem dar a resposta.",
                  "Pergunte quais alternativas foram descartadas e por quê.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que decisão recente você tomou pensando mais em como explicá-la do que em como acertar?",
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
        slug: "combinados-claros",
        titulo: "Combinados claros",
        aulas: [
          {
            slug: "combinados-com-dono-prazo-e-criterio",
            titulo: "Combinados com dono, prazo e critério",
            resumo:
              "Como transformar intenções vagas em compromissos que podem ser acompanhados.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Muitos compromissos de trabalho nascem vagos. Alguém diz que vai olhar o assunto, a reunião termina e cada pessoa sai com uma ideia diferente do que foi combinado. Semanas depois, a cobrança surge como surpresa e vira discussão sobre memória. Boa parte do que parece falta de responsabilidade é, na verdade, falta de clareza sobre o que se esperava e de quem.",
                  "Para que alguém possa responder por algo, precisa saber três coisas: o que exatamente deve entregar, até quando e como será avaliado se a entrega está pronta. Esse último ponto é o mais esquecido. Um critério de pronto, mesmo simples, evita que a mesma tarefa seja considerada concluída por uma pessoa e pela metade por outra.",
                  "Também é importante que haja um único dono para cada combinado. Várias pessoas podem colaborar, mas uma delas precisa responder pelo andamento e levantar a mão quando algo travar. Dono não é quem faz tudo sozinho; é quem garante que o compromisso não fique órfão. Fechar cada reunião repassando dono, prazo e critério leva poucos minutos e economiza muitas conversas depois.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Feche a próxima reunião com três perguntas",
                passos: [
                  "Nos últimos cinco minutos da próxima reunião, liste os combinados feitos.",
                  "Para cada um, pergunte em voz alta quem é o dono, qual é o prazo e como saberemos que está pronto.",
                  "Envie a lista por escrito ao grupo no mesmo dia.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quantos dos compromissos que você assumiu nesta semana têm um critério claro de pronto?",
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
          {
            slug: "acompanhar-sem-microgerenciar",
            titulo: "Acompanhar sem microgerenciar",
            resumo:
              "Como manter o compromisso visível sem tirar a autonomia de quem executa.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Depois de um combinado claro, vem a tentação oposta: acompanhar tão de perto que a pessoa deixa de se sentir dona do trabalho. Pedidos de atualização constantes, revisões de cada detalhe e decisões tomadas por cima comunicam desconfiança, mesmo quando a intenção é ajudar. O efeito costuma ser o contrário do esperado: menos iniciativa e mais espera por instruções.",
                  "As pessoas tendem a se engajar mais quando sentem que têm escolha sobre como fazer o trabalho, que estão ficando mais competentes e que fazem parte de um grupo que se importa com elas. Accountability bem-feita preserva essas três condições. Combina o que precisa ser entregue e deixa margem real para a pessoa decidir o como, oferecendo ajuda quando ela pede ou quando o risco aumenta.",
                  "Uma forma prática de equilibrar isso é combinar desde o início o ritmo e o formato do acompanhamento: uma conversa curta por semana, uma atualização escrita em dia fixo ou um aviso quando algo sair do previsto. Quando o acompanhamento é previsível e acordado, ele deixa de parecer vigilância e passa a ser parte do combinado, como o prazo e o critério de pronto.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Combine o ritmo do acompanhamento",
                passos: [
                  "Escolha uma entrega delegada recentemente e pergunte à pessoa com que frequência ela prefere atualizar você.",
                  "Combinem juntos o formato e o momento dessas atualizações.",
                  "Evite pedir notícias fora desse ritmo, a não ser que surja um risco novo.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que situações o seu acompanhamento ajuda o time, e em quais ele serve mais para acalmar a sua própria ansiedade?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Ryan, R. M. e Deci, E. L.",
                    ano: 2000,
                    titulo:
                      "Self-Determination Theory and the Facilitation of Intrinsic Motivation, Social Development, and Well-Being",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "quando-o-combinado-nao-se-cumpre",
        titulo: "Quando o combinado não se cumpre",
        aulas: [
          {
            slug: "conversa-sobre-compromisso-nao-cumprido",
            titulo: "A conversa sobre o compromisso não cumprido",
            resumo:
              "Um roteiro para falar de uma entrega que não aconteceu sem acusar nem relevar.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Antes de conversar",
                paragrafos: [
                  "Quando um compromisso não é cumprido, duas reações fáceis aparecem. Uma é relevar, para evitar desconforto, o que ensina ao time que os combinados são opcionais. A outra é cobrar com dureza, partindo do princípio de que houve descaso. Nenhuma das duas ajuda a entender o que aconteceu. Antes da conversa, vale separar o fato, que é a entrega não realizada, da história que você já contou a si mesmo sobre o motivo.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Durante a conversa",
                paragrafos: [
                  "Comece pelo fato, de forma neutra e específica, lembrando o que foi combinado e o que aconteceu. Em seguida, pergunte e ouça. Muitas vezes há informação que você não tinha: prioridades concorrentes, dependências travadas, um critério que não estava claro. Pergunte também como você pode ter contribuído para a situação, por exemplo com pedidos simultâneos ou mudanças de rumo.",
                  "Termine com um novo combinado, e não com uma advertência genérica: o que muda daqui para frente, quem faz o quê e como vocês vão perceber mais cedo se algo voltar a travar. Se o padrão se repetir, a conversa seguinte pode ser mais firme, agora com base em fatos acumulados. Firmeza e respeito não são opostos; ambos dependem de clareza.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare a conversa por escrito",
                passos: [
                  "Escreva em uma frase o que foi combinado e o que de fato aconteceu, sem adjetivos.",
                  "Liste duas perguntas abertas para entender o que a outra pessoa viveu no período.",
                  "Defina o que você precisa que esteja combinado ao final da conversa.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que história você costuma contar a si mesmo quando alguém não entrega o que prometeu?",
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
            slug: "julgar-a-decisao-nao-so-o-resultado",
            titulo: "Julgar a decisão, não só o resultado",
            resumo:
              "Como o olhar em retrospectiva distorce a avaliação de quem errou.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Depois que sabemos como uma história terminou, ela parece ter sido previsível desde o início. Esse efeito de retrospectiva faz decisões razoáveis parecerem descuidadas quando o resultado foi ruim e decisões arriscadas parecerem brilhantes quando o resultado foi bom. Em conversas de accountability, isso leva a cobrar das pessoas um conhecimento que elas não tinham no momento em que decidiram.",
                  "Um efeito próximo é avaliar a qualidade da decisão pelo resultado. Uma escolha bem pensada pode dar errado por fatores fora de controle, e uma escolha apressada pode dar certo por sorte. Se o time é cobrado apenas pelo desfecho, aprende a evitar riscos que valeriam a pena e a esconder decisões que funcionaram por acaso, e não por mérito.",
                  "Para avaliar melhor, reconstrua a situação como ela era antes do resultado: que informação estava disponível, que alternativas foram consideradas, que restrições de tempo e recursos existiam. Pergunte se, com o que se sabia naquele momento, a decisão foi razoável. Essa pergunta não isenta ninguém, mas coloca a cobrança no lugar certo: na qualidade do processo, que é o que de fato pode ser melhorado.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reconstrua uma decisão",
                passos: [
                  "Escolha uma decisão recente que teve resultado ruim no seu time.",
                  "Com as pessoas envolvidas, liste o que se sabia e o que não se sabia no momento da escolha.",
                  "Separe o que foi erro de processo do que foi azar e combine uma melhoria só para o primeiro.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que decisão sua foi elogiada por um bom resultado que, olhando com honestidade, dependeu de sorte?",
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
        ],
      },
      {
        slug: "sustentar-o-padrao",
        titulo: "Sustentar o padrão",
        aulas: [
          {
            slug: "quem-lidera-presta-contas-primeiro",
            titulo: "Quem lidera presta contas primeiro",
            resumo:
              "Por que o exemplo de quem tem mais poder define o que accountability significa no time.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Os times aprendem o que accountability significa observando quem tem mais poder. Se a liderança cobra prazos e qualidade, mas não comenta os próprios atrasos e erros, a mensagem é que prestar contas vale só para alguns. Essa assimetria cria ressentimento e incentiva as pessoas a esconder problemas, porque o padrão parece servir mais para julgar do que para melhorar.",
                  "Prestar contas primeiro significa tornar visíveis os próprios compromissos e o que aconteceu com eles. Contar ao time que uma decisão sua não funcionou, explicar o raciocínio que você usou e dizer o que vai fazer diferente são gestos simples. Eles mostram que errar e responder pelo erro é compatível com competência, o que torna mais fácil para os outros fazerem o mesmo.",
                  "Esse exemplo funciona melhor quando é regular, e não apenas em grandes crises. Compartilhar no início de uma reunião um compromisso que você não cumpriu e o que aprendeu leva menos de um minuto. Feito com frequência, sem dramatização nem autocrítica excessiva, ajuda a criar um ambiente em que padrões altos e segurança para falar convivem no dia a dia.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Abra a próxima reunião com um compromisso seu",
                passos: [
                  "Escolha um compromisso seu que não saiu como planejado nas últimas semanas.",
                  "Conte ao time em poucas frases o que aconteceu, o que aprendeu e o que fará diferente.",
                  "Observe se alguém compartilha algo parecido nas reuniões seguintes.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que compromisso seu o time percebeu que não foi cumprido, mas nunca ouviu você comentar?",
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
            slug: "reconhecer-o-progresso",
            titulo: "Reconhecer o progresso, não só cobrar",
            resumo:
              "Como dar visibilidade aos avanços diários mantém o compromisso vivo.",
            duracaoMinutos: 7,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quando a palavra accountability só aparece em momentos de falha, o time associa o tema a desconforto. Uma forma de equilibrar isso é dar a mesma atenção ao que avança. Entre os eventos que mais influenciam a motivação e o humor no trabalho está a sensação de progresso em algo que importa, mesmo quando o passo é pequeno.",
                  "Isso não exige grandes cerimônias. Exige percepção e um pouco de método. Reconhecer quando uma dependência foi destravada, quando um cliente difícil respondeu bem ou quando uma pessoa resolveu algo sem precisar de ajuda mostra que o acompanhamento serve também para notar o que funciona. Do mesmo modo, remover obstáculos que travam o avanço é uma das formas mais concretas de apoio.",
                  "O cuidado é não transformar reconhecimento em elogio genérico. Assim como o feedback corretivo, ele funciona melhor quando é específico e ligado ao trabalho: o que avançou, por que importa e o que isso permite fazer a seguir. Quando os avanços ficam visíveis, cobrar o que ainda falta deixa de soar como desconfiança e passa a ser parte natural de acompanhar um compromisso juntos.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Registre um avanço por dia",
                passos: [
                  "Durante cinco dias, anote no fim do expediente um avanço concreto do seu time, por menor que seja.",
                  "Ao final da semana, compartilhe essa lista com o grupo em poucas linhas.",
                  "Pergunte ao time qual obstáculo, se removido, mais aceleraria o progresso da próxima semana.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que avanço do seu time aconteceu nesta semana e passou sem que ninguém comentasse?",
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
];
