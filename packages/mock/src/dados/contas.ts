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
 * Empresas, pessoas e o histórico com que o mock sobe. As datas são relativas
 * ao momento em que ele sobe, para o Início e a meta semanal mostrarem a
 * semana corrente.
 */

export interface EmpresaMock {
  readonly id: EmpresaId;
  readonly nome: string;
  /** Slugs dos cursos contratados. O aluno só vê estes. */
  readonly pacote: readonly string[];
  readonly obrigatorios: readonly {
    readonly cursoSlug: string;
    readonly prazoEmDias: number;
    readonly textoVisivel: string | null;
  }[];
  /** O próximo encontro da empresa, ligado a um curso do pacote. */
  readonly proximoEvento: {
    readonly id: EventoAoVivoId;
    readonly pilar: Pilar;
    readonly cursoSlug: string;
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

export interface AtividadeMock {
  readonly cursoSlug: string;
  /** Posição da aula no curso, começando em zero. */
  readonly aula: number;
  readonly diasAtras: number;
  /** `null` conclui a aula; um número deixa o vídeo parado nessa fração. */
  readonly fracaoVideo: number | null;
}

export interface UsuarioMock {
  readonly id: UsuarioId;
  readonly empresaId: EmpresaId;
  readonly nome: string;
  readonly email: string;
  /** SHA-256 de `email:senha`, em hexadecimal. A senha não fica no repositório. */
  readonly senhaHash: string;
  readonly papeis: readonly Papel[];
  readonly cargo: string;
  readonly lidera: boolean;
  readonly objetivos: readonly Objetivo[];
  readonly metaSemanal: number | null;
  /** Cursos em que a pessoa se matriculou por conta própria. */
  readonly matriculas: readonly {
    readonly cursoSlug: string;
    readonly diasAtras: number;
  }[];
  readonly atividades: readonly AtividadeMock[];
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

export const empresasMock: readonly EmpresaMock[] = [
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
      cursoSlug: "conversas-dificeis",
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
      cursoSlug: "seguranca-psicologica-na-pratica",
      titulo: "Sessão presencial: segurança psicológica no time",
      diaDaSemana: 2,
      hora: 9,
      duracaoMinutos: 120,
      modalidade: "presencial",
      local: "Auditório do 3º andar, sede São Paulo",
    },
  },
];

export const usuariosMock: readonly UsuarioMock[] = [
  {
    id: usuarioIdSchema.parse("usuario-marina"),
    empresaId: lumen,
    nome: "Marina Duarte",
    email: "marina.duarte@lumenenergia.com.br",
    senhaHash:
      "fd319e1557e0175643509bfbe174863563115778f26687f4d2c81a685fe3378c",
    papeis: ["aluno"],
    cargo: "Coordenadora de operações",
    lidera: true,
    objetivos: ["decidir-sob-pressao", "fortalecer-o-time"],
    metaSemanal: 3,
    matriculas: [
      { cursoSlug: "significado-no-trabalho", diasAtras: 31 },
      { cursoSlug: "decisao-sob-pressao", diasAtras: 16 },
    ],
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
        cursoSlug: "decisao-sob-pressao",
        aula: 6,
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
          "O que eu chamava de falta de propósito era cansaço do fechamento de outubro. Combinei com a minha gestora uma semana mais leve antes de pensar em trocar de área.",
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 1,
        diasAtras: 14,
        texto:
          "Boa parte da urgência da semana veio de pedidos que chegaram sem prazo e eu tratei como se fossem para hoje. Renegociei dois deles e ninguém se incomodou.",
      },
      {
        cursoSlug: "decisao-sob-pressao",
        aula: 4,
        diasAtras: 6,
        texto:
          "Confio demais na primeira impressão quando escolho quem chamar para um projeto. Na escala de dezembro pedi uma segunda opinião e apareceu um nome que eu não tinha considerado.",
      },
    ],
  },
  {
    id: usuarioIdSchema.parse("usuario-rafael"),
    empresaId: ponte,
    nome: "Rafael Lima",
    email: "rafael.lima@ponteseguros.com.br",
    senhaHash:
      "9c48bc1428b657043d12738bfa7a9dd02bfe8a90c6d395165c8b25eb1286651b",
    papeis: ["aluno"],
    cargo: "Analista de sinistros",
    lidera: false,
    objetivos: ["proteger-o-foco", "ritmo-sustentavel"],
    metaSemanal: null,
    matriculas: [],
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
