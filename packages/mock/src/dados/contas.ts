import {
  empresaIdSchema,
  usuarioIdSchema,
  type EmpresaId,
  type ObjetivoAluno,
  type Papel,
  type PerfilAluno,
  type UsuarioId,
} from "@mind/contrato";

import {
  cursosDashboardMock,
  gruposMembrosDashboard,
} from "./membros-dashboard";

/**
 * Empresas, pessoas e o histórico com que o mock sobe. As datas são relativas
 * ao momento em que ele sobe, para o Início e a meta semanal mostrarem a
 * semana corrente.
 */

export interface EmpresaMock {
  readonly id: EmpresaId;
  /** Cursos que a empresa pede com prazo; o pacote vem do mock de Empresas. */
  readonly obrigatorios: readonly {
    readonly cursoSlug: string;
    readonly prazoEmDias: number;
    readonly textoVisivel: string | null;
  }[];
}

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
  /** Hash do login de demonstração, ou `null` para membros sem login. */
  readonly senhaHash: string | null;
  readonly papeis: readonly Papel[];
  /** O perfil inicial, ou `null` se a pessoa ainda não respondeu. */
  readonly perfil: PerfilAluno | null;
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

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");

export const empresasMock: readonly EmpresaMock[] = [
  {
    id: lumen,
    obrigatorios: [
      {
        cursoSlug: "conversas-dificeis",
        prazoEmDias: 12,
        textoVisivel: "Pedido para todas as lideranças até o fim do ciclo",
      },
    ],
  },
  {
    id: ponte,
    obrigatorios: [
      {
        cursoSlug: "riscos-psicossociais-no-trabalho",
        prazoEmDias: 40,
        textoVisivel: null,
      },
    ],
  },
];

const usuariosDashboardMock: readonly UsuarioMock[] =
  gruposMembrosDashboard.flatMap(({ id: empresaId, membros }) =>
    membros.map(({ id, nome, email }): UsuarioMock => {
      const agora = Date.now();
      const diasAtras = (data: string) =>
        (agora - Date.parse(data)) / 86_400_000;

      return {
        id,
        empresaId,
        nome,
        email,
        senhaHash: null,
        papeis: ["aluno"],
        perfil: null,
        metaSemanal: null,
        matriculas: cursosDashboardMock.matriculas
          .filter((registro) => registro.alunoId === id)
          .map((registro) => ({
            cursoSlug: registro.cursoId.replace(/^curso-/, ""),
            diasAtras: diasAtras(registro.data),
          })),
        // O histórico existente suporta conclusões e vídeos pausados, mas
        // não um simples início de aula de texto. Nunca o converta em conclusão.
        atividades: cursosDashboardMock.conclusoesAula
          .filter((registro) => registro.alunoId === id)
          .map((registro) => ({
            cursoSlug: registro.cursoId.replace(/^curso-/, ""),
            aula: registro.ordemAula,
            diasAtras: diasAtras(registro.data),
            fracaoVideo: null,
          })),
        reflexoes: [],
      };
    }),
  );

export const usuariosMock: readonly UsuarioMock[] = [
  {
    id: usuarioIdSchema.parse("usuario-marina"),
    empresaId: lumen,
    nome: "Marina Duarte",
    email: "marina.duarte@lumenenergia.com.br",
    senhaHash:
      "fd319e1557e0175643509bfbe174863563115778f26687f4d2c81a685fe3378c",
    papeis: ["aluno"],
    perfil: {
      cargo: "Coordenadora de operações",
      lidera: true,
      objetivos: ["decidir-sob-pressao", "fortalecer-o-time"],
      tema: "conversas-e-conflito",
    },
    metaSemanal: 3,
    matriculas: [
      { cursoSlug: "produtividade-sustentavel-e-burnout", diasAtras: 31 },
      { cursoSlug: "decisao-sob-pressao", diasAtras: 16 },
    ],
    atividades: [
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 0,
        diasAtras: 30,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 1,
        diasAtras: 29,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 2,
        diasAtras: 27,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 3,
        diasAtras: 26,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 4,
        diasAtras: 23,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 5,
        diasAtras: 22,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 6,
        diasAtras: 20,
        fracaoVideo: null,
      },
      {
        cursoSlug: "produtividade-sustentavel-e-burnout",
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
        cursoSlug: "conversas-dificeis",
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
        cursoSlug: "produtividade-sustentavel-e-burnout",
        aula: 7,
        diasAtras: 19,
        texto:
          "O plano da semana do fechamento cabia no papel, não na energia que eu tinha. Combinei com a minha gestora tirar duas entregas da semana e passar para a seguinte.",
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
    perfil: null,
    metaSemanal: null,
    matriculas: [],
    atividades: [],
    reflexoes: [],
  },
  {
    id: usuarioIdSchema.parse("usuario-admin-lumen"),
    empresaId: lumen,
    nome: "Admin Lumen",
    email: "admin@lumen.example",
    senhaHash:
      "d2760741d22cbfd5c1203f1b3a7ff669c89a8b89a839d15808a5a5c950e7f2fd",
    papeis: ["admin"],
    perfil: null,
    metaSemanal: null,
    matriculas: [],
    atividades: [],
    reflexoes: [],
  },
  {
    id: usuarioIdSchema.parse("usuario-admin-ponte"),
    empresaId: ponte,
    nome: "Admin Ponte",
    email: "admin@ponte.example",
    senhaHash:
      "4b6ac41b172ad172e18d183dea8375ecbad491a7675072dddcf87f081bfe7ce9",
    papeis: ["admin"],
    perfil: null,
    metaSemanal: null,
    matriculas: [],
    atividades: [],
    reflexoes: [],
  },
  {
    // Equipe da plataforma, atuando na Lumen: mostra o QR da sala e
    // credencia ingressos. Não é aluno, então não tem perfil nem histórico.
    id: usuarioIdSchema.parse("usuario-equipe-plataforma"),
    empresaId: lumen,
    nome: "Equipe Mind",
    email: "equipe@mind.example",
    senhaHash:
      "674be003ae183b3dfdbc5be3ed437a9e5d00e73e7e4cdb04fd12315d2482df0a",
    papeis: ["plataforma"],
    perfil: null,
    metaSemanal: null,
    matriculas: [],
    atividades: [],
    reflexoes: [],
  },
  ...usuariosDashboardMock,
];

/** Meta semanal quando o aluno ainda não escolheu (camada padrão). */
export const META_SEMANAL_PADRAO = 2;

/** Fração do vídeo que precisa ser assistida para a aula contar (padrão). */
export const FRACAO_VIDEO_PARA_CONCLUIR = 0.8;

/** Regras de recomendação, cadastradas como dado e lidas em ordem. */
export const regrasRecomendacao: readonly {
  readonly objetivo: ObjetivoAluno;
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
    cursoSlug: "produtividade-sustentavel-e-burnout",
    motivo: "Você quer reencontrar sentido no trabalho.",
  },
  {
    objetivo: "dar-e-receber-feedback",
    cursoSlug: "feedback-erro-e-aprendizagem",
    motivo: "Você quer dar e receber feedback com menos atrito.",
  },
];
