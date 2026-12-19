import {
  aulaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  versaoConteudoIdSchema,
  type AulaEditor,
  type CursoEditor,
  type Jornada,
  type ModuloEditor,
  type Pilar,
  type TextoRico,
} from "@mind/contrato";

const demos: readonly {
  pilar: Pilar;
  nome: string;
  tema: string;
  descricao: string;
  cursos: readonly {
    slug: string;
    titulo: string;
    acao: string;
    pergunta: string;
  }[];
}[] = [
  {
    pilar: "flow",
    nome: "Flow",
    tema: "Você",
    descricao: "Hábitos individuais para o trabalho.",
    cursos: [
      {
        slug: "decisao-sob-pressao",
        titulo: "Decisão sob pressão",
        acao: "Antes de escolher, anote duas opções.",
        pergunta: "O que mudou ao fazer uma pausa?",
      },
      {
        slug: "foco-e-atencao-no-trabalho-hibrido",
        titulo: "Foco e atenção no trabalho híbrido",
        acao: "Reserve dez minutos sem notificações.",
        pergunta: "Qual distração mais interrompeu seu trabalho?",
      },
      {
        slug: "conversas-dificeis",
        titulo: "Conversas difíceis",
        acao: "Escreva o que observou, sem interpretar a intenção.",
        pergunta: "Que pergunta abriria a conversa?",
      },
    ],
  },
  {
    pilar: "focus",
    nome: "Focus",
    tema: "Trabalho",
    descricao: "Experimentos para a organização do trabalho.",
    cursos: [
      {
        slug: "significado-no-trabalho",
        titulo: "Significado no trabalho",
        acao: "Identifique quem usa a próxima entrega.",
        pergunta: "Que parte do seu trabalho mais importa para essa pessoa?",
      },
      {
        slug: "produtividade-sustentavel-e-burnout",
        titulo: "Produtividade sustentável e burnout",
        acao: "Liste uma tarefa que pode ser adiada.",
        pergunta: "Qual expectativa precisa ser renegociada?",
      },
      {
        slug: "riscos-psicossociais-no-trabalho",
        titulo: "Riscos psicossociais no trabalho",
        acao: "Descreva uma condição de trabalho que merece atenção.",
        pergunta: "Que mudança na organização poderia ser discutida?",
      },
    ],
  },
  {
    pilar: "mastery",
    nome: "Mastery",
    tema: "Time",
    descricao: "Práticas para aprender em equipe.",
    cursos: [
      {
        slug: "seguranca-psicologica-na-pratica",
        titulo: "Segurança psicológica na prática",
        acao: "Convide o time a nomear um risco antes da decisão.",
        pergunta: "Quem ainda não teve oportunidade de falar?",
      },
      {
        slug: "feedback-erro-e-aprendizagem",
        titulo: "Feedback, erro e aprendizagem",
        acao: "Descreva um erro e a mudança que será testada.",
        pergunta: "Que informação teria ajudado antes?",
      },
      {
        slug: "accountability-sem-medo",
        titulo: "Accountability sem medo",
        acao: "Combine responsável e prazo para uma ação.",
        pergunta: "O que precisa ficar explícito no combinado?",
      },
    ],
  },
];

export const textoDemo = (texto: string): TextoRico => [
  { tipo: "paragrafo", trechos: [{ texto, negrito: false, italico: false }] },
];

export const criarCatalogoDemo = () => {
  const jornadas = new Map<Jornada["id"], Jornada>();
  const cursos = new Map<CursoEditor["id"], CursoEditor>();
  const modulos = new Map<ModuloEditor["id"], ModuloEditor>();
  const aulas = new Map<AulaEditor["id"], AulaEditor>();
  const versoes = new Map<
    ReturnType<typeof versaoConteudoIdSchema.parse>,
    NonNullable<AulaEditor["publicada"]>
  >();
  for (const { pilar, nome, tema, descricao, cursos: exemplos } of demos) {
    const jornadaId = jornadaIdSchema.parse(`jornada-${pilar}`);
    jornadas.set(jornadaId, { id: jornadaId, pilar, nome, tema, descricao });
    for (const { slug, titulo, acao, pergunta } of exemplos) {
      const cursoId = cursoIdSchema.parse(`curso-${slug}`);
      const dados = {
        jornadaId,
        titulo,
        subtitulo: `Prática de ${tema.toLowerCase()}`,
        descricao: `Formação fictícia: ${titulo}.`,
        objetivos: [acao],
        duracaoMinutos: 20,
        encontro: null,
      };
      cursos.set(cursoId, { id: cursoId, rascunho: dados, publicado: dados });
      for (const [indice, etapa] of [
        "Observar",
        "Preparar",
        "Experimentar",
        "Revisar",
      ].entries()) {
        const posicao = indice + 1;
        const moduloId = moduloIdSchema.parse(`modulo-${slug}-${posicao}`);
        modulos.set(moduloId, {
          id: moduloId,
          cursoId,
          posicao,
          titulo: etapa,
        });
        const id = aulaIdSchema.parse(`aula-${slug}-${posicao}`);
        const aula = {
          id,
          tipo: "texto",
          titulo: `${etapa}: ${titulo}`,
          duracaoMinutos: 5,
          blocos: [
            {
              id: blocoIdSchema.parse(`${id}-texto`),
              tipo: "texto",
              conteudo: textoDemo(
                `Nesta aula de demonstração, o convite é ${etapa.toLowerCase()} uma situação do seu trabalho.`,
              ),
            },
            {
              id: blocoIdSchema.parse(`${id}-aplique`),
              tipo: "aplique",
              conteudo: textoDemo(acao),
            },
            {
              id: blocoIdSchema.parse(`${id}-reflita`),
              tipo: "reflita",
              pergunta,
            },
          ],
        } satisfies NonNullable<AulaEditor["publicada"]>;
        aulas.set(id, {
          id,
          moduloId,
          posicao: 1,
          rascunho: aula,
          publicada: aula,
        });
        versoes.set(versaoConteudoIdSchema.parse(`versao-${id}`), aula);
      }
    }
  }
  return { jornadas, cursos, modulos, aulas, versoes };
};
