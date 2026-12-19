import {
  empresaIdSchema,
  eventoAoVivoIdSchema,
  usuarioIdSchema,
  type EmpresaId,
  type EventoAoVivoId,
  type Papel,
  type Pilar,
  type UsuarioId,
} from "@mind/contrato";

/**
 * História de demonstração do mock. Tudo é fictício. As datas são relativas
 * ao momento em que o mock sobe, para o Início e a meta semanal sempre
 * mostrarem algo atual.
 */

export interface EmpresaDemo {
  readonly id: EmpresaId;
  readonly nome: string;
  /** Slugs dos cursos contratados. O aluno só vê estes. */
  readonly pacote: readonly string[];
  readonly obrigatorios: readonly {
    readonly cursoSlug: string;
    readonly prazoEmDias: number;
    readonly textoVisivel: string | null;
  }[];
  readonly proximoEvento: {
    readonly id: EventoAoVivoId;
    readonly pilar: Pilar;
    readonly titulo: string;
    /** Dia da semana (0 = domingo) e hora local do próximo encontro. */
    readonly diaDaSemana: number;
    readonly hora: number;
    readonly duracaoMinutos: number;
    readonly modalidade: "online" | "presencial" | "hibrido";
    readonly local: string;
  };
}

/** Objetivos que o aluno marca no perfil inicial; a recomendação lê como dado. */
export type Objetivo =
  | "decidir-sob-pressao"
  | "proteger-o-foco"
  | "reencontrar-sentido"
  | "ritmo-sustentavel"
  | "fortalecer-o-time"
  | "dar-e-receber-feedback";

export interface AtividadeDemo {
  readonly cursoSlug: string;
  /** Posição da aula no curso, começando em zero. */
  readonly aula: number;
  readonly diasAtras: number;
  /** `null` conclui a aula; um número deixa o vídeo parado nessa fração. */
  readonly fracaoVideo: number | null;
}

export interface UsuarioDemo {
  readonly id: UsuarioId;
  readonly empresaId: EmpresaId;
  readonly nome: string;
  readonly email: string;
  readonly senha: string;
  readonly papeis: readonly Papel[];
  readonly cargo: string;
  readonly lidera: boolean;
  readonly objetivos: readonly Objetivo[];
  readonly metaSemanal: number | null;
  readonly atividades: readonly AtividadeDemo[];
  readonly reflexoes: readonly {
    readonly cursoSlug: string;
    readonly aula: number;
    readonly diasAtras: number;
    readonly texto: string;
  }[];
}

const todosOsCursos = [
  "decisao-sob-pressao",
  "foco-e-atencao-no-trabalho-hibrido",
  "conversas-dificeis",
  "significado-no-trabalho",
  "produtividade-sustentavel-e-burnout",
  "riscos-psicossociais-no-trabalho",
  "seguranca-psicologica-na-pratica",
  "feedback-erro-e-aprendizagem",
  "accountability-sem-medo",
];

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");

export const empresasDemo: readonly EmpresaDemo[] = [
  {
    id: lumen,
    nome: "Lumen Energia",
    pacote: todosOsCursos,
    obrigatorios: [
      {
        cursoSlug: "seguranca-psicologica-na-pratica",
        prazoEmDias: 12,
        textoVisivel: "Pedido para todas as lideranças até o fim do ciclo",
      },
      {
        cursoSlug: "riscos-psicossociais-no-trabalho",
        prazoEmDias: 40,
        textoVisivel: null,
      },
    ],
    proximoEvento: {
      id: eventoAoVivoIdSchema.parse("evento-conversas-ao-vivo"),
      pilar: "flow",
      titulo: "Encontro ao vivo: conversas difíceis na prática",
      diaDaSemana: 4,
      hora: 19,
      duracaoMinutos: 60,
      modalidade: "online",
      local: "Sala ao vivo da plataforma",
    },
  },
  {
    id: ponte,
    nome: "Ponte Seguros",
    pacote: [
      "decisao-sob-pressao",
      "foco-e-atencao-no-trabalho-hibrido",
      "produtividade-sustentavel-e-burnout",
      "seguranca-psicologica-na-pratica",
      "feedback-erro-e-aprendizagem",
      "accountability-sem-medo",
    ],
    obrigatorios: [],
    proximoEvento: {
      id: eventoAoVivoIdSchema.parse("evento-seguranca-presencial"),
      pilar: "mastery",
      titulo: "Sessão presencial: segurança psicológica no time",
      diaDaSemana: 2,
      hora: 9,
      duracaoMinutos: 120,
      modalidade: "presencial",
      local: "Auditório do 3º andar, sede São Paulo",
    },
  },
];

export const usuariosDemo: readonly UsuarioDemo[] = [
  {
    id: usuarioIdSchema.parse("usuario-marina"),
    empresaId: lumen,
    nome: "Marina Duarte",
    email: "marina@lumen.exemplo",
    senha: "demo1234",
    papeis: ["aluno"],
    cargo: "Coordenadora de operações",
    lidera: true,
    objetivos: ["decidir-sob-pressao", "fortalecer-o-time"],
    metaSemanal: 3,
    atividades: [
      {
        cursoSlug: "significado-no-trabalho",
        aula: 0,
        diasAtras: 30,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 1,
        diasAtras: 29,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 2,
        diasAtras: 27,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 3,
        diasAtras: 26,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 4,
        diasAtras: 23,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 5,
        diasAtras: 22,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 6,
        diasAtras: 20,
        fracaoVideo: null,
      },
      {
        cursoSlug: "significado-no-trabalho",
        aula: 7,
        diasAtras: 19,
        fracaoVideo: null,
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 0,
        diasAtras: 15,
        fracaoVideo: null,
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 1,
        diasAtras: 14,
        fracaoVideo: null,
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 2,
        diasAtras: 12,
        fracaoVideo: null,
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 3,
        diasAtras: 9,
        fracaoVideo: null,
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 4,
        diasAtras: 6,
        fracaoVideo: null,
      },
      {
        cursoSlug: "seguranca-psicologica-na-pratica",
        aula: 0,
        diasAtras: 2,
        fracaoVideo: null,
      },
      {
        cursoSlug: "seguranca-psicologica-na-pratica",
        aula: 1,
        diasAtras: 1,
        fracaoVideo: 0.4,
      },
    ],
    reflexoes: [
      {
        cursoSlug: "significado-no-trabalho",
        aula: 7,
        diasAtras: 19,
        texto:
          "Mostrei ao time o retorno de um cliente sobre a entrega de outubro. Duas pessoas comentaram depois que não sabiam que aquilo tinha chegado tão longe.",
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 2,
        diasAtras: 12,
        texto:
          "Percebi que, quando o prazo aperta, eu chamo de urgência o que é irritação. Nomear isso antes da reunião de quinta deixou a conversa mais curta e mais clara.",
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 4,
        diasAtras: 6,
        texto:
          "Pedi que alguém defendesse a opção contrária antes de fecharmos a escala de dezembro. Apareceu um risco de folga que eu não tinha visto.",
      },
    ],
  },
  {
    id: usuarioIdSchema.parse("usuario-rafael"),
    empresaId: ponte,
    nome: "Rafael Lima",
    email: "rafael@ponte.exemplo",
    senha: "demo1234",
    papeis: ["aluno"],
    cargo: "Analista de sinistros",
    lidera: false,
    objetivos: ["proteger-o-foco", "ritmo-sustentavel"],
    metaSemanal: null,
    atividades: [],
    reflexoes: [],
  },
];

/** Meta semanal quando o aluno ainda não escolheu (camada padrão). */
export const META_SEMANAL_PADRAO = 2;

/** Fração do vídeo que precisa ser assistida para a aula contar (padrão). */
export const FRACAO_VIDEO_PARA_CONCLUIR = 0.8;

/** Regras de recomendação, cadastradas como dado e lidas em ordem. */
export const regrasRecomendacao: readonly {
  readonly objetivo: Objetivo;
  readonly cursoSlug: string;
  readonly motivo: string;
}[] = [
  {
    objetivo: "decidir-sob-pressao",
    cursoSlug: "conversas-dificeis",
    motivo:
      "Você quer decidir com mais calma sob pressão, e as conversas difíceis são onde a pressão aparece.",
  },
  {
    objetivo: "fortalecer-o-time",
    cursoSlug: "feedback-erro-e-aprendizagem",
    motivo: "Você lidera um time e quer que ele fale mais cedo.",
  },
  {
    objetivo: "fortalecer-o-time",
    cursoSlug: "accountability-sem-medo",
    motivo: "Combina com o seu objetivo de fortalecer o time.",
  },
  {
    objetivo: "proteger-o-foco",
    cursoSlug: "foco-e-atencao-no-trabalho-hibrido",
    motivo: "Você contou que quer proteger o seu foco.",
  },
  {
    objetivo: "ritmo-sustentavel",
    cursoSlug: "produtividade-sustentavel-e-burnout",
    motivo: "Você quer um ritmo de trabalho que dure.",
  },
  {
    objetivo: "decidir-sob-pressao",
    cursoSlug: "decisao-sob-pressao",
    motivo: "Você quer decidir com mais calma sob pressão.",
  },
  {
    objetivo: "reencontrar-sentido",
    cursoSlug: "significado-no-trabalho",
    motivo: "Você quer reencontrar sentido no trabalho.",
  },
  {
    objetivo: "dar-e-receber-feedback",
    cursoSlug: "feedback-erro-e-aprendizagem",
    motivo: "Você quer dar e receber feedback com menos atrito.",
  },
];
