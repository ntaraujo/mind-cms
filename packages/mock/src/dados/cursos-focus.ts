import type { CursoSemente } from "./tipos";

export const cursosFocus: readonly CursoSemente[] = [
  {
    slug: "significado-no-trabalho",
    pilar: "focus",
    titulo: "Significado no trabalho",
    subtitulo:
      "Como reconhecer e ampliar o sentido do que você faz, mesmo sob pressão.",
    descricao:
      "O sentido no trabalho não depende só da missão da empresa ou de grandes causas: ele nasce de autonomia, competência, vínculos e progresso visível. Neste curso você entende de onde ele vem e aprende a ajustar a própria rotina, e a da equipe, para que ele apareça com mais frequência.",
    objetivos: [
      "Identificar as fontes de sentido presentes no seu trabalho",
      "Redesenhar tarefas, relações e a forma de enxergar o próprio papel",
      "Criar condições para que a equipe perceba progresso e propósito",
    ],
    modulos: [
      {
        slug: "de-onde-vem-o-sentido",
        titulo: "De onde vem o sentido",
        aulas: [
          {
            slug: "tres-necessidades-basicas",
            titulo: "Três necessidades que sustentam a motivação",
            resumo:
              "Autonomia, competência e vínculo como base para um engajamento que dura.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quando alguém diz que o trabalho perdeu a graça, raramente está falando do salário ou do cargo. Costuma faltar algo mais difícil de nomear. A teoria da autodeterminação, desenvolvida por Ryan e Deci, propõe que a motivação mais estável aparece quando três necessidades psicológicas são atendidas: autonomia, competência e vínculo. Elas não são luxo. Funcionam como nutrientes, e sua falta se nota aos poucos, em forma de apatia ou irritação.",
                  "Autonomia não significa fazer o que se quer. Significa sentir que as próprias ações nascem de escolhas que você endossa, e não apenas de pressão externa. Competência é a sensação de dominar o que se faz e de evoluir nisso. Vínculo é perceber que você pertence a um grupo e que as pessoas ao redor se importam com o resultado e com quem o produz.",
                  "Em ambientes exigentes, as três costumam ser as primeiras a sofrer. Prazos apertados reduzem a margem de escolha, mudanças constantes impedem que alguém se sinta bom no que faz, e reuniões corridas deixam pouco espaço para conexão. Reconhecer qual delas está mais fraca no seu caso já orienta onde agir, em vez de esperar que a motivação volte sozinha.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Faça um diagnóstico de cinco minutos",
                passos: [
                  "No fim de três dias desta semana, dê uma nota de 1 a 5 para autonomia, competência e vínculo naquele dia.",
                  "Anote, ao lado da nota mais baixa, o que aconteceu que a explica.",
                  "Na sexta, escolha uma pequena mudança para a necessidade que ficou mais vezes abaixo de 3.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Das três necessidades, de qual você sente mais falta hoje, e desde quando isso acontece?",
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
          {
            slug: "sentido-se-constroi",
            titulo: "Sentido se constrói no cotidiano",
            resumo:
              "Por que o sentido do trabalho depende também do que você faz com o próprio cargo.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Muita gente espera que o sentido do trabalho venha pronto, junto com o cargo ou com a missão da empresa.",
              "Wrzesniewski e Dutton mostram outra coisa: as pessoas moldam ativamente o próprio trabalho, mesmo em funções bem definidas.",
              "Elas mudam quais tarefas fazem e como fazem, com quem se relacionam e como interpretam o que fazem.",
              "Esse redesenho silencioso tem nome: job crafting, ou redesenho do trabalho.",
              "Ele não exige trocar de emprego nem pedir autorização para tudo. Começa em ajustes pequenos, dentro da margem que você já tem.",
              "Ao longo deste curso, você vai experimentar esses ajustes um de cada vez.",
              "A pergunta que guia tudo é simples: o que, no meu trabalho de hoje, posso tornar um pouco mais meu?",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A descrição de cargo diz o que precisa ser entregue, mas deixa muita coisa em aberto: a ordem das tarefas, o cuidado com cada uma, as pessoas que você procura, o significado que você atribui ao resultado. Wrzesniewski e Dutton chamaram de redesenho do trabalho o conjunto de ajustes que as pessoas fazem nesse espaço, muitas vezes sem perceber.",
                  "Esses ajustes acontecem em três frentes. Nas tarefas, quando alguém muda o escopo ou a forma de executar. Nas relações, quando escolhe com quem interagir e com que frequência. E na percepção, quando passa a enxergar o próprio trabalho como parte de algo maior. Cada frente pode aumentar ou reduzir o sentido, dependendo da direção do ajuste.",
                  "O ponto prático é que o sentido não é apenas algo que a empresa entrega ou retira. Uma parte dele está ao seu alcance, mesmo quando o cenário é rígido. Isso não elimina problemas estruturais, como excesso de carga ou falta de reconhecimento, mas impede que você dependa inteiramente deles para se sentir conectado ao que faz.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mapeie sua margem de manobra",
                passos: [
                  "Liste cinco atividades que você fez nesta semana.",
                  "Marque em quais você teve alguma escolha sobre como fazer, com quem ou em que ordem.",
                  "Escolha uma delas para ajustar de propósito na próxima semana.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que parte do seu trabalho você já moldou sem perceber, e o que isso diz sobre o que você valoriza?",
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
        slug: "redesenhar-o-proprio-trabalho",
        titulo: "Redesenhar o próprio trabalho",
        aulas: [
          {
            slug: "ajustar-tarefas",
            titulo: "Ajustar as tarefas",
            resumo:
              "Como mudar escopo e forma de execução para aproximar o trabalho das suas forças.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Mais do que cumprir a lista",
                paragrafos: [
                  "Ajustar tarefas é a forma mais visível de redesenho. Pode significar assumir uma atividade que usa melhor suas habilidades, mudar a sequência para ganhar fôlego ou acrescentar um cuidado que torna a entrega mais sua. Um analista que passa a documentar os próprios aprendizados para o time, por exemplo, transforma uma rotina repetitiva em algo que também ensina.",
                  "O efeito vem de aproximar o que você faz daquilo em que é bom e do que gosta de fazer. Isso alimenta a sensação de competência e, com o tempo, também a de autonomia, porque o trabalho passa a carregar escolhas suas. Não é preciso mudar muito: um ajuste pequeno, mantido por semanas, costuma pesar mais do que uma grande reorganização.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Os limites do ajuste",
                paragrafos: [
                  "Redesenhar tarefas tem limites. Mudanças que afetam colegas, prazos ou acordos com clientes precisam ser combinadas, e o objetivo não é empurrar o que é chato para outra pessoa. Também vale observar se o ajuste está somando carga. Acrescentar tarefas que dão sentido sem retirar nenhuma pode virar, rapidamente, mais uma fonte de cansaço.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Teste um ajuste de tarefa por uma semana",
                passos: [
                  "Escolha uma tarefa recorrente que hoje parece mecânica.",
                  "Defina uma mudança concreta na forma de fazê-la, que dependa só de você.",
                  "No fim da semana, observe se a tarefa ficou mais leve, mais pesada ou igual.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que habilidade sua quase não aparece no seu trabalho atual, e onde ela poderia caber?",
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
          {
            slug: "ajustar-relacoes-e-percepcao",
            titulo: "Ajustar relações e a forma de enxergar o trabalho",
            resumo:
              "As frentes menos óbvias do redesenho: com quem você trabalha e como interpreta o que faz.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Com quem você trabalha",
                paragrafos: [
                  "Boa parte do sentido no trabalho passa por outras pessoas. Ajustar relações significa escolher, dentro do possível, com quem conversar, a quem pedir ajuda e para quem mostrar o resultado. Uma profissional de suporte que passa a ouvir, de vez em quando, o retorno de quem atendeu ganha uma visão do efeito do seu trabalho que a fila de chamados esconde.",
                  "Também vale olhar para o lado oposto: relações que drenam energia sem contrapartida. Nem sempre é possível evitá-las, mas é possível mudar o formato, a frequência ou o momento do contato. Essas escolhas costumam parecer pequenas, e por isso mesmo são as primeiras a ser deixadas de lado quando a agenda aperta.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Como você interpreta o que faz",
                paragrafos: [
                  "A terceira frente é cognitiva: muda a forma de enxergar a mesma atividade. Revisar contratos pode ser visto como burocracia ou como a proteção de quem depende daquele acordo. A tarefa não muda, mas o vínculo com ela, sim. Não se trata de se convencer de que tudo é nobre, e sim de reconhecer conexões reais que a rotina tende a apagar.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Aproxime-se de quem recebe seu trabalho",
                passos: [
                  "Identifique uma pessoa ou área que usa o resultado do que você faz.",
                  "Marque uma conversa curta para entender como aquilo é usado na prática.",
                  "Anote uma coisa que você não sabia e que muda a forma como vê sua entrega.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quem se beneficia do seu trabalho e quase nunca aparece no seu dia?",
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
        slug: "progresso-e-envolvimento",
        titulo: "Progresso e envolvimento",
        aulas: [
          {
            slug: "pequenas-vitorias",
            titulo: "O efeito das pequenas vitórias",
            resumo:
              "Por que perceber avanço num trabalho que importa é um dos motores mais fortes do engajamento.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Amabile e Kramer analisaram registros diários de profissionais e chegaram a uma conclusão simples de enunciar: entre os acontecimentos que melhoram um dia de trabalho, o que mais se destaca é a sensação de ter avançado em algo que importa. Não precisa ser uma grande conquista. Um problema destravado ou uma etapa concluída já muda a disposição para o dia seguinte.",
                  "O contrário também vale. Dias de retrocesso, em que o trabalho é desfeito, bloqueado ou ignorado, pesam bastante no humor e na motivação. Em rotinas aceleradas, o progresso existe, mas fica invisível: as entregas são absorvidas pela próxima demanda, e ninguém para para notar o que andou. O resultado é a impressão de correr sem sair do lugar.",
                  "Tornar o progresso visível é uma prática, não um traço de personalidade. Registrar o que avançou, quebrar projetos longos em etapas que possam ser concluídas e reconhecer em voz alta o que foi resolvido são formas simples de devolver ao trabalho a sensação de movimento. Para quem lidera, remover obstáculos costuma ajudar mais do que qualquer discurso motivacional.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Registre o que avançou",
                passos: [
                  "Reserve os últimos cinco minutos do expediente, durante cinco dias.",
                  "Anote uma coisa que avançou, por menor que seja, e uma coisa que travou.",
                  "Na sexta, releia as notas e veja o que se repete nos travamentos.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quando foi a última vez que você sentiu que seu trabalho andou, e o que tornou isso possível?",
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
          {
            slug: "quando-o-trabalho-prende",
            titulo: "Quando o trabalho prende a atenção",
            resumo:
              "O estado de fluxo e as condições que o tornam mais provável no dia a dia.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Csikszentmihalyi chamou de fluxo o estado em que a pessoa fica tão envolvida numa atividade que o tempo parece passar de outro jeito e a autocrítica diminui. Não é exclusivo de artistas ou atletas. Ele aparece também numa planilha difícil, numa negociação bem conduzida ou na escrita de um relatório, desde que algumas condições estejam presentes.",
                  "As principais são um objetivo claro, retorno rápido sobre o andamento e um desafio que esteja um pouco acima da habilidade atual, mas não muito. Quando o desafio é baixo demais, surge o tédio. Quando é alto demais, surge a ansiedade. O espaço entre os dois é estreito e muda conforme a pessoa aprende.",
                  "Rotinas fragmentadas dificultam esse estado, porque cada interrupção desmonta uma concentração que levou minutos para se formar. Por isso o fluxo não é só questão de gostar do que se faz. Depende também de proteger períodos sem interrupção e de ajustar a dificuldade da tarefa, pedindo mais desafio quando o trabalho virou automático ou mais apoio quando ficou além do alcance.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Calibre o desafio de uma tarefa",
                passos: [
                  "Escolha uma tarefa desta semana que hoje parece entediante ou ansiosa demais.",
                  "Se for entediante, acrescente uma meta de qualidade ou de tempo; se gerar ansiedade, divida em partes menores ou peça apoio.",
                  "Faça a tarefa num bloco sem notificações e observe como foi sua concentração.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que atividades do seu trabalho você perde a noção do tempo, e quanto espaço elas têm na sua semana?",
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
        ],
      },
      {
        slug: "sentido-na-equipe",
        titulo: "Sentido na equipe",
        aulas: [
          {
            slug: "liderar-com-autonomia",
            titulo: "Liderar com autonomia, não com controle",
            resumo:
              "Como apoiar a autonomia, a competência e o vínculo de quem trabalha com você.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quem lidera influencia diretamente as três necessidades básicas da equipe. Na teoria da autodeterminação, ambientes que apoiam a autonomia tendem a gerar motivação mais consistente do que ambientes baseados em controle, prêmio e punição. Isso não significa abrir mão de metas ou de cobrança. Significa mudar a forma como elas são apresentadas e acompanhadas.",
                  "Na prática, apoiar autonomia envolve explicar o porquê das decisões, oferecer escolhas reais sobre o como e reconhecer a perspectiva de quem executa, inclusive quando ela discorda. Apoiar competência envolve dar retorno útil e desafios no tamanho certo. Apoiar vínculo envolve criar momentos em que as pessoas se conheçam além das tarefas.",
                  "Sob pressão, o reflexo comum é apertar o controle: mais relatórios, mais checagens, menos margem. Às vezes isso é necessário por um período. Mantido por muito tempo, costuma produzir uma equipe que cumpre o que é pedido e nada além, porque deixou de enxergar o trabalho como seu. Vale perguntar, antes de cada nova checagem, que problema ela resolve.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Explique o porquê antes do como",
                passos: [
                  "Escolha uma demanda que você vai repassar à equipe nesta semana.",
                  "Ao apresentá-la, explique por que ela importa e o que está em jogo.",
                  "Pergunte como a equipe prefere executar e acolha pelo menos uma sugestão.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que controle você mantém sobre a equipe por hábito, e não porque ainda é necessário?",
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
          {
            slug: "mostrar-o-efeito-do-trabalho",
            titulo: "Mostrar à equipe o efeito do trabalho",
            resumo:
              "Como ligar o esforço diário ao que ele produz para clientes, colegas e a própria empresa.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Muitas equipes trabalham longe de quem se beneficia do que fazem. A entrega sai, passa por outras áreas e o retorno nunca chega. Seligman inclui o sentido, entendido como pertencer e servir a algo maior do que si mesmo, entre os elementos do florescimento humano. No trabalho, uma das formas mais diretas de nutrir isso é tornar visível o efeito das entregas.",
                  "Isso pode ser feito sem cerimônia: compartilhar o retorno de um cliente, contar como um relatório foi usado numa decisão, convidar alguém de outra área para mostrar o resultado de um projeto. O cuidado é não transformar o gesto em discurso pronto. As pessoas percebem quando o propósito é usado só para pedir mais esforço.",
                  "Também ajuda reconhecer o progresso coletivo, e não só os resultados finais. Em reuniões de acompanhamento, reservar alguns minutos para o que avançou, e para o que a equipe destravou junta, equilibra a atenção que normalmente vai toda para os problemas. Esse hábito, repetido, muda a forma como o grupo conta a própria história.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Traga um retorno real para a equipe",
                passos: [
                  "Procure um exemplo concreto de como o trabalho da equipe foi usado ou fez diferença recentemente.",
                  "Compartilhe esse exemplo na próxima reunião, em poucos minutos e sem exagero.",
                  "Pergunte ao grupo que outros efeitos do trabalho eles gostariam de conhecer.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Sua equipe saberia dizer, hoje, para quem o trabalho dela faz diferença?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Seligman, M. E. P.",
                    ano: 2011,
                    titulo: "Flourish",
                  },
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
    slug: "produtividade-sustentavel-e-burnout",
    pilar: "focus",
    titulo: "Produtividade sustentável e burnout",
    subtitulo:
      "Entregar bem por muito tempo, sem transformar o esforço em desgaste crônico.",
    descricao:
      "Burnout não é falta de força de vontade: é a resposta a um estresse crônico no trabalho que não foi bem administrado. Este curso mostra como reconhecer os sinais, proteger a atenção, recuperar energia e conversar sobre carga com quem pode mudá-la.",
    objetivos: [
      "Reconhecer os sinais de burnout em si e na equipe",
      "Organizar a rotina para proteger atenção e recuperação",
      "Negociar carga e prioridades com clareza",
    ],
    modulos: [
      {
        slug: "entender-o-burnout",
        titulo: "Entender o burnout",
        aulas: [
          {
            slug: "o-que-e-burnout",
            titulo: "O que é burnout, e o que não é",
            resumo:
              "As três dimensões do burnout e por que ele é tratado como fenômeno ocupacional.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Na CID-11, a Organização Mundial da Saúde descreve o burnout como uma síndrome resultante de estresse crônico no local de trabalho que não foi gerenciado com sucesso. A classificação o trata como um fenômeno ocupacional, e não como uma condição médica em si. Isso desloca a conversa: o foco não está só na pessoa, mas na relação entre ela e o ambiente em que trabalha.",
                  "A descrição envolve três dimensões. A primeira é a exaustão, um cansaço que não passa com uma noite de sono ou um fim de semana. A segunda é o distanciamento mental do trabalho, que aparece como cinismo, negativismo ou indiferença. A terceira é a queda na sensação de eficácia profissional, a impressão de que nada do que se faz dá resultado.",
                  "Maslach e Leiter, que estudam o tema há décadas, chamam atenção para um ponto: o burnout se instala aos poucos. Dias ruins e semanas puxadas fazem parte de qualquer carreira. O sinal de alerta é a persistência, quando cansaço, distanciamento e sensação de ineficácia se tornam o padrão. Diagnóstico é tarefa de profissional de saúde, mas reconhecer o padrão cedo é tarefa de todos.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Observe o padrão, não o dia",
                passos: [
                  "Durante esta semana, anote no fim de cada dia seu nível de energia, de envolvimento e de sensação de eficácia.",
                  "Compare com a forma como você se sentia alguns meses atrás.",
                  "Se o padrão preocupar, converse com alguém de confiança ou procure um profissional de saúde.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Das três dimensões, qual você notaria primeiro em si, e qual tende a esconder?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Organização Mundial da Saúde",
                    ano: 2019,
                    titulo: "CID-11: burnout como fenômeno ocupacional (QD85)",
                  },
                  {
                    autoria: "Maslach, C. e Leiter, M. P.",
                    ano: 2016,
                    titulo:
                      "Understanding the Burnout Experience: Recent Research and Its Implications for Psychiatry",
                  },
                ],
              },
            ],
          },
          {
            slug: "demandas-e-recursos",
            titulo: "Demandas e recursos",
            resumo:
              "Um modelo simples para entender por que algumas cargas desgastam e outras não.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Duas pessoas com a mesma carga de trabalho podem terminar o mês de formas muito diferentes. Uma desgastada, a outra apenas cansada.",
              "O modelo de demandas e recursos, de Bakker e Demerouti, ajuda a entender essa diferença.",
              "Demandas são o que o trabalho exige de esforço contínuo: volume, prazos, pressão emocional, conflitos.",
              "Recursos são o que ajuda a dar conta disso: autonomia, apoio dos colegas, retorno claro, chance de aprender.",
              "Quando as demandas crescem e os recursos não acompanham, o desgaste se acumula. Recursos bons amortecem a pressão.",
              "Reduzir demandas nem sempre está ao seu alcance. Fortalecer recursos, quase sempre, está.",
              "Nesta aula, você vai olhar para a sua balança e escolher um recurso para fortalecer.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "O modelo de demandas e recursos organiza o trabalho em dois grupos de fatores. As demandas são aspectos que exigem esforço físico ou mental contínuo, como volume alto, prazos curtos, interrupções frequentes ou contato com situações emocionalmente pesadas. Os recursos são aspectos que ajudam a atingir objetivos, reduzem o custo das demandas ou estimulam crescimento, como autonomia, apoio e retorno.",
                  "Segundo Bakker e Demerouti, os dois grupos seguem caminhos distintos. Demandas altas e persistentes levam ao desgaste e, com o tempo, a problemas de saúde. Recursos alimentam motivação e engajamento. Além disso, os recursos funcionam como amortecedores: a mesma pressão pesa menos quando há apoio, clareza e margem para decidir como trabalhar.",
                  "A consequência prática é que a pergunta sobre burnout não deve ser só quanto trabalho existe, mas também com que recursos ele é feito. Em muitas equipes, cortar demandas depende de decisões que ninguém ali controla. Já melhorar recursos, como acordos de apoio, retorno mais frequente ou clareza de prioridades, costuma estar mais ao alcance.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Faça o balanço da sua semana",
                passos: [
                  "Liste as três demandas que mais pesaram nesta semana.",
                  "Ao lado de cada uma, anote os recursos que você teve, ou não teve, para lidar com ela.",
                  "Escolha um recurso que você pode pedir ou construir, como uma conversa de alinhamento ou um apoio pontual.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que recurso, se aparecesse amanhã, mudaria mais a forma como você vive a sua carga?",
              },
              {
                tipo: "referencias",
                itens: [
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
      {
        slug: "atencao-como-recurso",
        titulo: "Atenção como recurso",
        aulas: [
          {
            slug: "o-preco-das-interrupcoes",
            titulo: "O preço das interrupções",
            resumo:
              "Como interrupções frequentes aceleram o trabalho e aumentam o estresse ao mesmo tempo.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Mark, Gudith e Klocke estudaram o que acontece quando pessoas são interrompidas durante uma tarefa. O resultado contraria a intuição: quem é interrompido tende a compensar trabalhando mais rápido, e a qualidade imediata pode até se manter. O custo aparece em outro lugar, na forma de mais estresse, frustração, pressão de tempo e esforço percebido.",
                  "Esse achado ajuda a explicar por que dias cheios de mensagens e pedidos rápidos terminam com a sensação de ter corrido muito. O trabalho foi feito, mas sob um esforço maior do que o necessário. Repetido por semanas, esse padrão transforma a rotina numa sequência de pequenas acelerações, e o cansaço passa a parecer normal.",
                  "Nem toda interrupção é evitável, e algumas são parte legítima do trabalho. O que costuma faltar é critério: quais canais exigem resposta imediata, quais podem esperar e em que horários a equipe aceita ser interrompida. Sem esse acordo, cada pessoa decide sozinha, e a regra que prevalece é a de responder a tudo o tempo todo.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Combine janelas de resposta",
                passos: [
                  "Observe por dois dias quais interrupções realmente precisavam de resposta imediata.",
                  "Proponha à equipe um acordo simples sobre o que é urgente e por qual canal ele chega.",
                  "Defina dois horários por dia para responder ao que não é urgente.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Quantas das suas respostas imediatas desta semana eram, de fato, urgentes?",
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
            slug: "trabalho-profundo-na-agenda-cheia",
            titulo: "Trabalho profundo numa agenda cheia",
            resumo:
              "Como abrir espaço para o trabalho que exige concentração sem ignorar o resto.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "A mente que fica para trás",
                paragrafos: [
                  "Leroy descreveu um efeito que quase todo mundo já sentiu: ao passar de uma tarefa para outra, parte da atenção continua presa à anterior. Esse resíduo de atenção é maior quando a primeira tarefa ficou incompleta ou sem um ponto claro de parada. Na prática, alternar entre e-mails, reuniões e análises significa trabalhar quase sempre com a mente dividida.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Proteger o trabalho que importa",
                paragrafos: [
                  "Newport chama de trabalho profundo as atividades feitas em concentração sem distrações, capazes de levar as habilidades ao limite e de produzir algo difícil de replicar. Ele argumenta que esse tipo de trabalho fica mais raro justamente quando se torna mais valioso. Não por falta de vontade, mas porque a agenda é tomada por tarefas rasas, que parecem produtivas e exigem pouco.",
                  "Para quem tem a agenda cheia, a saída raramente é se isolar por dias. É mais realista reservar blocos regulares, deixar um ponto de parada anotado antes de trocar de tarefa e agrupar as atividades rasas em horários próprios. A liderança tem papel decisivo aqui: um bloco de concentração só se sustenta se a equipe souber que ele será respeitado.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Reserve dois períodos para trabalho profundo",
                passos: [
                  "Marque na agenda dois períodos desta semana para uma única tarefa importante.",
                  "Antes de cada período, feche as notificações e anote onde parou a tarefa anterior.",
                  "Ao terminar, registre o que avançou e o próximo passo, para retomar com menos esforço.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que trabalho só você pode fazer bem, e quanto tempo de atenção inteira ele recebe hoje?",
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
                  { autoria: "Newport, C.", ano: 2016, titulo: "Deep Work" },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "recuperar-energia",
        titulo: "Recuperar energia",
        aulas: [
          {
            slug: "desligar-de-verdade",
            titulo: "Desligar de verdade",
            resumo:
              "As quatro experiências que ajudam a recuperar energia fora do trabalho.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Descansar não é só parar de trabalhar. Sonnentag e Fritz identificaram quatro experiências associadas à recuperação: o desligamento psicológico, que é deixar de pensar no trabalho; o relaxamento; as experiências de domínio, como aprender algo novo fora do expediente; e a sensação de controle sobre o próprio tempo livre. Cada uma contribui de um jeito diferente.",
                  "O desligamento psicológico costuma ser o mais difícil para quem vive sob pressão. É possível estar fisicamente em casa e mentalmente na reunião de amanhã, conferindo mensagens a cada meia hora. Nesse caso, o tempo livre existe no relógio, mas não na experiência. A energia não volta, e o dia seguinte começa com a mesma tensão com que o anterior terminou.",
                  "Por isso, a recuperação depende de rituais simples, e não de grandes viagens. Encerrar o expediente com uma lista do que fica para amanhã, afastar o celular de trabalho em certos horários e ter atividades que absorvam a atenção de outra forma ajudam a mente a mudar de modo. O objetivo não é esquecer o trabalho, é poder voltar a ele inteiro.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Crie um ritual de encerramento",
                passos: [
                  "Nos últimos dez minutos do expediente, anote o que ficou pendente e o primeiro passo de amanhã.",
                  "Desative as notificações de trabalho até um horário combinado do dia seguinte.",
                  "Escolha, para a noite, uma atividade que ocupe sua atenção por completo, ainda que curta.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que, fora do trabalho, ocupa sua mente a ponto de o trabalho sair dela?",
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
            slug: "dar-nome-ao-que-sente",
            titulo: "Dar nome ao que você sente",
            resumo:
              "Como reconhecer e nomear emoções ajuda a regular o estresse antes que ele se acumule.",
            duracaoMinutos: 8,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Pessoas sob pressão costumam descrever o próprio estado com uma única palavra: corrido. Por trás dela podem estar coisas bem diferentes, como irritação, medo de errar, frustração ou tristeza. Lieberman e colegas observaram que colocar sentimentos em palavras reduz a atividade da amígdala, uma região ligada a respostas emocionais intensas. Nomear o que se sente já é, portanto, uma forma de regular.",
                  "Gross organizou o campo da regulação emocional mostrando que existem várias estratégias possíveis, em momentos diferentes: escolher ou mudar a situação, deslocar a atenção, reinterpretar o que está acontecendo ou modular a resposta depois que a emoção já surgiu. Algumas, como suprimir de forma sistemática o que se sente, tendem a custar mais caro ao longo do tempo.",
                  "No trabalho, a utilidade disso é prática. Quem percebe que está irritado, e não apenas cansado, pode decidir adiar uma resposta, pedir esclarecimento ou fazer uma pausa antes de uma conversa difícil. Esse pequeno intervalo entre sentir e agir é o que evita que o estresse do dia vire reação impulsiva, e que o acúmulo dessas reações vire desgaste.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Faça uma pausa para nomear",
                passos: [
                  "Defina dois momentos fixos do dia para se perguntar o que está sentindo agora.",
                  "Responda com uma palavra mais precisa do que cansado ou corrido.",
                  "Se a emoção for forte, escolha uma ação antes de responder a alguém: esperar, perguntar ou caminhar.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que emoção aparece com frequência no seu trabalho e quase nunca recebe um nome?",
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
        slug: "ritmo-sustentavel-na-equipe",
        titulo: "Ritmo sustentável na equipe",
        aulas: [
          {
            slug: "seis-areas-de-desgaste",
            titulo: "Seis áreas onde o desgaste começa",
            resumo:
              "Carga, controle, reconhecimento, comunidade, justiça e valores como pontos de atenção da equipe.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Maslach e Leiter propõem olhar o burnout como um desencontro entre a pessoa e o trabalho, e não como uma falha individual. Esse desencontro tende a aparecer em seis áreas: carga de trabalho, controle sobre as decisões, recompensa e reconhecimento, senso de comunidade, justiça e valores. Quanto maior o desajuste em uma ou mais delas, maior o risco de desgaste.",
                  "A carga é a mais citada, mas raramente está sozinha. Uma equipe pode aguentar períodos intensos quando sente que tem voz nas decisões, que o esforço é reconhecido e que as regras valem para todos. O mesmo volume, sem esses elementos, pesa muito mais. Por isso, aumentar prazo ou contratar nem sempre resolve, se o problema principal está em outra área.",
                  "Para quem lidera, as seis áreas funcionam como um roteiro de diagnóstico. Em vez de perguntar de modo genérico se a equipe está bem, vale perguntar onde o desajuste é maior. As respostas costumam variar entre as pessoas, e isso também é informação. Nem tudo estará ao seu alcance, mas saber onde está o problema evita gastar energia na solução errada.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mapeie as seis áreas com a equipe",
                passos: [
                  "Apresente as seis áreas numa reunião curta, sem pedir respostas na hora.",
                  "Peça que cada pessoa indique, de forma anônima, as duas áreas que mais pesam hoje.",
                  "Escolha com o grupo uma área para tratar primeiro e uma ação para as próximas duas semanas.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em qual das seis áreas o seu desajuste com o trabalho é maior neste momento?",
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
                ],
              },
            ],
          },
          {
            slug: "conversar-sobre-carga",
            titulo: "Conversar sobre carga com quem decide",
            resumo:
              "Como levar o tema da sobrecarga a uma conversa produtiva, sem soar como queixa.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Por que essa conversa trava",
                paragrafos: [
                  "Falar sobre excesso de trabalho com a liderança costuma ser adiado até que a situação fique insustentável. Há medo de parecer pouco comprometido, de ser comparado a colegas ou de abrir um conflito. Stone, Patton e Heen mostram que conversas difíceis carregam três camadas: o que aconteceu, as emoções envolvidas e o que aquilo diz sobre a identidade de cada um.",
                  "No tema da carga, a camada da identidade pesa muito. Quem pede ajuda pode sentir que está admitindo incapacidade, e quem lidera pode ouvir uma crítica à sua gestão. Quando essas camadas ficam implícitas, a conversa vira disputa sobre quem está certo, e o problema concreto, que é o volume de trabalho, fica em segundo plano.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Como levar o tema",
                paragrafos: [
                  "Uma forma de destravar é tratar a carga como um problema compartilhado. Em vez de apresentar uma queixa, apresente um retrato: o que está na sua lista, quanto tempo cada item exige e o que fica de fora. Depois, pergunte quais são as prioridades na visão de quem decide. A conversa passa a ser sobre escolhas, e não sobre resistência.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Leve um retrato, não uma queixa",
                passos: [
                  "Liste suas entregas atuais com uma estimativa honesta de tempo para cada uma.",
                  "Marque o que está em risco de atrasar ou de perder qualidade.",
                  "Marque uma conversa com sua liderança e peça ajuda para definir o que vem primeiro e o que pode esperar.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que você teme que pensem de você quando fala sobre a sua carga?",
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
    ],
  },
  {
    slug: "riscos-psicossociais-no-trabalho",
    pilar: "focus",
    titulo: "Riscos psicossociais no trabalho",
    subtitulo:
      "Reconhecer, avaliar e reduzir os fatores do trabalho que afetam a saúde mental.",
    descricao:
      "Riscos psicossociais são aspectos da organização e das relações de trabalho que podem causar dano à saúde mental e física. Este curso explica o que são, como entram na gestão de riscos prevista pela NR-1 e o que líderes e equipes podem fazer no dia a dia para reduzi-los.",
    objetivos: [
      "Identificar os principais fatores de risco psicossocial na rotina",
      "Entender o papel da NR-1 e da ISO 45003 na gestão desses riscos",
      "Agir como líder para prevenir danos e apoiar quem precisa",
    ],
    modulos: [
      {
        slug: "o-que-sao-riscos-psicossociais",
        titulo: "O que são riscos psicossociais",
        aulas: [
          {
            slug: "riscos-que-nao-se-veem",
            titulo: "Riscos que não se veem",
            resumo:
              "O que caracteriza um risco psicossocial e por que ele exige gestão, e não só cuidado individual.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Quando se fala em segurança do trabalho, a imagem comum é de capacete, sinalização e máquinas protegidas. Os riscos psicossociais são de outra natureza: surgem da forma como o trabalho é organizado, gerido e vivido nas relações. A ISO 45003 os relaciona à organização do trabalho, a fatores sociais e a aspectos do ambiente e das tarefas que podem afetar a saúde psicológica.",
                  "Exemplos incluem demandas excessivas ou mal definidas, pouca autonomia, metas inalcançáveis, falta de apoio, conflitos frequentes, assédio, insegurança sobre o emprego e comunicação deficiente em períodos de mudança. Nenhum desses fatores é raro, e justamente por isso tendem a ser tratados como parte normal do trabalho, e não como algo que pode e deve ser gerenciado.",
                  "A diferença central em relação ao cuidado individual é de responsabilidade. Programas de bem-estar, terapia e práticas de autocuidado têm valor, mas não corrigem uma meta impossível ou uma liderança abusiva. Gerenciar riscos psicossociais significa atuar sobre as condições que geram o dano, do mesmo modo que se age sobre uma máquina sem proteção, em vez de apenas tratar quem se machucou.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Mapeie os fatores da sua área",
                passos: [
                  "Liste as situações recorrentes da sua área que mais geram tensão nas pessoas.",
                  "Classifique cada uma: vem da organização do trabalho, das relações ou do ambiente?",
                  "Escolha uma que dependa de decisão da área, e não só de esforço individual.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que situação da sua rotina você aprendeu a considerar normal, mas que talvez seja um risco?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "ISO",
                    ano: 2021,
                    titulo:
                      "ISO 45003: Psychological Health and Safety at Work",
                  },
                ],
              },
            ],
          },
          {
            slug: "demanda-alta-pouca-decisao",
            titulo: "Demanda alta, pouca margem de decisão",
            resumo:
              "O modelo demanda-controle e o que ele revela sobre o desgaste no trabalho.",
            duracaoMinutos: 5,
            formato: "video",
            roteiro: [
              "Nem toda pressão no trabalho faz o mesmo estrago. O que muda o efeito é quanto controle a pessoa tem sobre como responder a ela.",
              "Karasek propôs olhar o trabalho a partir de duas dimensões: as demandas psicológicas e a margem de decisão.",
              "Demanda alta com pouca margem de decisão gera o que ele chamou de trabalho de alta tensão, associado a maior desgaste mental.",
              "Demanda alta com margem para decidir tende a gerar trabalho ativo: exigente, mas também fonte de aprendizado.",
              "A lição para quem gerencia é direta: ampliar a margem de decisão pode proteger as pessoas, mesmo quando a pressão continua.",
              "Isso inclui deixar a equipe escolher a ordem das tarefas, participar de decisões e usar mais das próprias habilidades.",
              "Nesta aula, você vai identificar onde a sua equipe tem pouca margem e o que pode ser devolvido a ela.",
            ],
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Karasek propôs um modelo que ficou conhecido como demanda-controle. De um lado, as demandas psicológicas do trabalho: volume, ritmo, pressão de tempo, exigências conflitantes. Do outro, a latitude de decisão, que combina a autonomia para decidir como trabalhar e a oportunidade de usar e desenvolver habilidades. O cruzamento das duas dimensões ajuda a entender por que alguns cargos adoecem mais do que outros.",
                  "O quadrante mais preocupante é o de alta demanda com baixa latitude de decisão, chamado de alta tensão. Nele, a pessoa precisa responder a muita pressão sem poder escolher como. Já a alta demanda combinada com alta latitude caracteriza o trabalho ativo, em que a exigência convive com aprendizado e motivação. A pressão, sozinha, não define o efeito.",
                  "Esse modelo tem uma consequência prática para a gestão. Muitas vezes não é possível reduzir prazos ou volume, mas é possível ampliar a margem de decisão: envolver a equipe na definição de prioridades, permitir que as pessoas organizem a própria sequência de tarefas, reduzir aprovações desnecessárias. São mudanças que não custam orçamento, mas exigem disposição para dividir controle.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Devolva uma decisão à equipe",
                passos: [
                  "Identifique uma decisão do dia a dia que hoje passa por você, mas que a equipe poderia tomar.",
                  "Combine com a equipe os critérios para tomá-la sem a sua aprovação.",
                  "Acompanhe por duas semanas e ajuste os critérios se for preciso.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Em que parte do seu trabalho você sente mais pressão e menos poder de escolha?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Karasek, R. A.",
                    ano: 1979,
                    titulo:
                      "Job Demands, Job Decision Latitude, and Mental Strain: Implications for Job Redesign",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "nr-1-e-gestao-de-riscos",
        titulo: "NR-1 e gestão de riscos",
        aulas: [
          {
            slug: "o-que-muda-com-a-nr-1",
            titulo: "O que muda com a NR-1",
            resumo:
              "Por que os fatores de riscos psicossociais passaram a fazer parte explícita do gerenciamento de riscos ocupacionais.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A Norma Regulamentadora nº 1 reúne as disposições gerais de segurança e saúde no trabalho no Brasil, incluindo o gerenciamento de riscos ocupacionais. A atualização publicada pelo Ministério do Trabalho e Emprego em 2024 deixou explícito que os fatores de riscos psicossociais relacionados ao trabalho fazem parte desse gerenciamento, ao lado dos demais riscos que a empresa já precisa identificar e controlar.",
                  "Na prática, temas como sobrecarga, pressão excessiva por resultados, assédio e falta de apoio deixam de ser tratados apenas como questões de clima ou de recursos humanos. Eles passam a integrar o inventário de riscos e o plano de ação da organização, com a mesma lógica aplicada a riscos físicos ou ergonômicos: identificar, avaliar, controlar e acompanhar.",
                  "Para líderes, a mudança tem um efeito direto. Decisões de gestão, como distribuição de tarefas, definição de metas e forma de dar retorno, passam a ser reconhecidas como fontes potenciais de risco. Isso não transforma cada gestor em especialista em saúde mental, mas exige atenção ao modo como o trabalho é organizado e disposição para participar do processo de avaliação.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Descubra como sua empresa trata o tema",
                passos: [
                  "Pergunte à área de segurança do trabalho ou de pessoas como os riscos psicossociais estão sendo incluídos no gerenciamento de riscos.",
                  "Pergunte qual é o papel esperado das lideranças nesse processo.",
                  "Anote uma informação da sua área que poderia ajudar nessa avaliação.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que decisão de gestão que você toma com frequência poderia, sem querer, gerar risco para a equipe?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Ministério do Trabalho e Emprego",
                    ano: 2024,
                    titulo:
                      "NR-1: fatores de riscos psicossociais no gerenciamento de riscos ocupacionais",
                  },
                ],
              },
            ],
          },
          {
            slug: "identificar-avaliar-agir-acompanhar",
            titulo: "Identificar, avaliar, agir, acompanhar",
            resumo:
              "O ciclo de gestão de riscos aplicado aos fatores psicossociais.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "A ISO 45003, norma internacional dedicada à saúde e à segurança psicológica no trabalho, propõe tratar os riscos psicossociais dentro do mesmo sistema de gestão usado para os demais riscos. O ciclo é conhecido: identificar perigos, avaliar o risco que representam, definir controles, implementar e verificar se funcionaram. A diferença está nas fontes de informação e nos cuidados necessários em cada etapa.",
                  "Para identificar, são úteis dados que a empresa já tem, como afastamentos, rotatividade, horas extras e queixas, somados à escuta das pessoas, por questionários ou conversas em grupo. A participação dos trabalhadores é central: quem vive a rotina enxerga riscos que não aparecem em relatórios. Essa escuta só funciona se houver confiança de que falar não trará prejuízo.",
                  "Na hora de agir, a prioridade são medidas que atuam na origem, como redistribuir carga, esclarecer papéis ou rever metas, antes de medidas que apenas ajudam as pessoas a suportar o problema. E acompanhar é parte do ciclo, não um detalhe: uma ação que não é revisada tende a virar documento esquecido, enquanto a condição que a motivou continua lá.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Aplique o ciclo a um fator da sua área",
                passos: [
                  "Escolha um fator de risco que você já percebe na sua área.",
                  "Reúna dois ou três dados ou relatos que mostrem o tamanho do problema.",
                  "Proponha uma ação na origem e defina quando e como verificar se ela funcionou.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Na sua área, as pessoas se sentem seguras para apontar um problema sem temer consequências?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "ISO",
                    ano: 2021,
                    titulo:
                      "ISO 45003: Psychological Health and Safety at Work",
                  },
                  {
                    autoria: "Ministério do Trabalho e Emprego",
                    ano: 2024,
                    titulo:
                      "NR-1: fatores de riscos psicossociais no gerenciamento de riscos ocupacionais",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "fatores-do-dia-a-dia",
        titulo: "Fatores do dia a dia",
        aulas: [
          {
            slug: "carga-papeis-e-clareza",
            titulo: "Carga, papéis e clareza",
            resumo:
              "Como sobrecarga e papéis mal definidos se tornam fontes de risco, e o que fazer a respeito.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Entre os fatores mais comuns de risco psicossocial estão os ligados ao conteúdo e à organização das tarefas: volume acima do possível, prazos que ignoram a realidade, exigências contraditórias e papéis mal definidos. No modelo de demandas e recursos de Bakker e Demerouti, esses elementos aparecem como demandas que consomem energia de forma contínua quando não são equilibradas.",
                  "A falta de clareza merece atenção especial. Quando a pessoa não sabe exatamente o que se espera dela, quem decide o quê ou qual entrega tem prioridade, gasta energia tentando adivinhar. Cada pedido novo vira uma negociação implícita, e o medo de errar aumenta. Em equipes pressionadas, essa ambiguidade costuma ser confundida com flexibilidade, mas o efeito é desgaste.",
                  "Boa parte desse risco pode ser reduzida com acordos simples: deixar explícitas as responsabilidades de cada pessoa, combinar critérios de prioridade e revisar a distribuição de tarefas sempre que surgir uma demanda nova relevante. São medidas que dependem mais de disciplina de gestão do que de recursos extras, e que funcionam como recurso para a equipe enfrentar períodos intensos.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Esclareça papéis em uma entrega",
                passos: [
                  "Escolha uma entrega da equipe em que há dúvida sobre quem faz o quê.",
                  "Liste com as pessoas envolvidas quem é responsável, quem apoia e quem decide.",
                  "Registre o combinado num lugar que todos consultem.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que parte do seu trabalho depende hoje de adivinhar o que os outros esperam?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "Bakker, A. B. e Demerouti, E.",
                    ano: 2007,
                    titulo: "The Job Demands-Resources Model: State of the Art",
                  },
                ],
              },
            ],
          },
          {
            slug: "relacoes-justica-e-reconhecimento",
            titulo: "Relações, justiça e reconhecimento",
            resumo:
              "Os fatores sociais do trabalho que protegem ou adoecem, do apoio ao assédio.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "O peso das relações",
                paragrafos: [
                  "Riscos psicossociais não vêm só da tarefa. Vêm também da forma como as pessoas se tratam. A ISO 45003 inclui entre os fatores sociais a qualidade das relações com colegas e lideranças, o apoio disponível, a violência, o assédio e o bullying. São fatores que muitas vezes ficam fora das conversas formais, mas pesam de modo decisivo sobre a saúde de quem trabalha.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Justiça e reconhecimento",
                paragrafos: [
                  "Maslach e Leiter apontam justiça e reconhecimento como áreas em que o desajuste alimenta o burnout. Quando as pessoas percebem que critérios de avaliação, promoção ou distribuição de tarefas são arbitrários, a confiança se desgasta. Quando o esforço não é notado, a sensação de eficácia cai. Em ambos os casos, o problema raramente é dito em voz alta, e aparece como afastamento.",
                  "Para quem lidera, há duas frentes. A primeira é cotidiana: reconhecer contribuições de forma específica, explicar critérios de decisão e tratar as pessoas com consistência. A segunda é de proteção: não tolerar comportamentos de desrespeito, intervir cedo em conflitos e conhecer os canais da empresa para lidar com denúncias de assédio. O silêncio da liderança, nesses casos, também comunica.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Torne um critério visível",
                passos: [
                  "Escolha uma decisão recorrente da área, como distribuição de tarefas ou folgas, que gera dúvidas.",
                  "Escreva em poucas linhas os critérios que você usa para tomá-la.",
                  "Compartilhe com a equipe e pergunte o que parece justo e o que não parece.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "Que comportamento na sua equipe você tem tolerado e que, visto de fora, talvez não devesse ser?",
              },
              {
                tipo: "referencias",
                itens: [
                  {
                    autoria: "ISO",
                    ano: 2021,
                    titulo:
                      "ISO 45003: Psychological Health and Safety at Work",
                  },
                  {
                    autoria: "Maslach, C. e Leiter, M. P.",
                    ano: 2016,
                    titulo:
                      "Understanding the Burnout Experience: Recent Research and Its Implications for Psychiatry",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        slug: "o-papel-da-lideranca",
        titulo: "O papel da liderança",
        aulas: [
          {
            slug: "seguranca-psicologica-como-protecao",
            titulo: "Segurança psicológica como proteção",
            resumo:
              "Por que equipes que podem falar sobre problemas gerenciam melhor os próprios riscos.",
            duracaoMinutos: 9,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: null,
                paragrafos: [
                  "Edmondson define segurança psicológica como a crença compartilhada de que a equipe é um lugar seguro para assumir riscos interpessoais, como fazer uma pergunta, admitir um erro ou discordar de alguém com mais poder. Em seu estudo de 1999, equipes com mais segurança psicológica mostraram mais comportamentos de aprendizagem, como pedir retorno e discutir falhas abertamente.",
                  "Essa condição tem relação direta com os riscos psicossociais. Sobrecarga, conflitos e assédio só podem ser tratados quando alguém tem coragem de nomeá-los. Em equipes onde falar é arriscado, os problemas ficam invisíveis até se tornarem graves, e aparecem tarde, na forma de afastamentos ou pedidos de demissão. A segurança psicológica funciona, portanto, como um sistema de alerta precoce.",
                  "Ela não significa ausência de cobrança nem conforto permanente. Edmondson insiste que padrões altos e segurança psicológica podem e devem coexistir. O que muda é a reação a más notícias: quem lidera agradece a quem trouxe o problema, faz perguntas antes de julgar e mostra, com o próprio exemplo, que reconhecer um erro não custa o lugar de ninguém.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Agradeça a próxima má notícia",
                passos: [
                  "Na próxima vez que alguém trouxer um problema, agradeça antes de qualquer outra coisa.",
                  "Faça uma pergunta para entender o contexto antes de propor solução.",
                  "Conte à equipe um erro seu recente e o que aprendeu com ele.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que as pessoas da sua equipe deixam de dizer a você, e por quê?",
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
                    autoria: "Edmondson, A. C.",
                    ano: 2018,
                    titulo: "The Fearless Organization",
                  },
                ],
              },
            ],
          },
          {
            slug: "quando-alguem-nao-esta-bem",
            titulo: "Quando alguém da equipe não está bem",
            resumo:
              "Como abrir uma conversa de cuidado sem invadir, diagnosticar ou prometer o que não pode cumprir.",
            duracaoMinutos: 10,
            formato: "texto",
            blocos: [
              {
                tipo: "texto",
                titulo: "Perceber os sinais",
                paragrafos: [
                  "Mudanças de comportamento costumam ser o primeiro sinal: alguém que era participativo e se fechou, atrasos que não aconteciam, irritação fora do habitual, isolamento. Quem lidera não precisa, nem deve, interpretar esses sinais como diagnóstico. O papel é perceber, abrir espaço para conversar e saber para onde encaminhar, caso a pessoa precise de apoio especializado.",
                ],
              },
              {
                tipo: "texto",
                titulo: "Conduzir a conversa",
                paragrafos: [
                  "Rosenberg propõe uma forma de comunicação que ajuda nesse momento: descrever o que foi observado sem julgamento, expressar o que se sente, reconhecer necessidades e fazer um pedido claro. Em vez de dizer que a pessoa anda desmotivada, dizer que notou que ela tem falado menos nas reuniões e que gostaria de saber como ela está. A diferença parece pequena, mas reduz a defensividade.",
                  "Durante a conversa, ouvir vale mais do que resolver. É importante não pressionar por detalhes, respeitar o que a pessoa escolhe contar e ser honesto sobre o que está ao seu alcance, como ajustar carga, prazos ou rotina. Também é papel da liderança conhecer os canais de apoio da empresa e indicá-los, preservando a privacidade do que foi compartilhado.",
                ],
              },
              {
                tipo: "aplique",
                titulo: "Prepare uma conversa de cuidado",
                passos: [
                  "Escreva, sem julgamento, o comportamento concreto que você observou.",
                  "Liste o que você pode oferecer de fato e os canais de apoio que a empresa disponibiliza.",
                  "Convide a pessoa para conversar em particular, num momento sem pressa.",
                ],
              },
              {
                tipo: "reflita",
                pergunta:
                  "O que torna difícil, para você, perguntar a alguém da equipe como essa pessoa realmente está?",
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
    ],
  },
];
