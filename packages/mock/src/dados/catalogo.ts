import {
  aulaIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  type AulaId,
  type AulaPublicada,
  type AulaResumo,
  type BlocoAula,
  type CursoDetalhe,
  type CursoId,
  type CursoResumo,
  type FormatoAula,
  type Jornada,
  type JornadaId,
  type ModuloId,
  type Pilar,
} from "@mind/contrato";

import { cursosFlow } from "./cursos-flow";
import { cursosFocus } from "./cursos-focus";
import { cursosMastery } from "./cursos-mastery";
import type { AulaSemente, CursoSemente } from "./tipos";

/** Cada fala do roteiro vira um slide desta duração no vídeo gerado. */
export const SEGUNDOS_POR_FALA = 7;

export const caminhoVideo = (cursoSlug: string) => `/midia/${cursoSlug}.mp4`;
export const caminhoLegendas = (cursoSlug: string) => `/midia/${cursoSlug}.vtt`;

const jornadasSemente: readonly {
  readonly pilar: Pilar;
  readonly nome: string;
  readonly tema: string;
  readonly descricao: string;
  readonly cursos: readonly CursoSemente[];
}[] = [
  {
    pilar: "flow",
    nome: "Flow",
    tema: "Você",
    descricao:
      "Liderar a si sob pressão: regular a reação, proteger o foco e sustentar conversas difíceis.",
    cursos: cursosFlow,
  },
  {
    pilar: "focus",
    nome: "Focus",
    tema: "Trabalho",
    descricao:
      "Dar sentido ao trabalho: propósito, engajamento, ritmo sustentável e riscos psicossociais.",
    cursos: cursosFocus,
  },
  {
    pilar: "mastery",
    nome: "Mastery",
    tema: "Time",
    descricao:
      "Times que falam cedo: segurança psicológica, feedback, erro que ensina e accountability.",
    cursos: cursosMastery,
  },
];

export interface AulaCatalogo {
  readonly publicada: AulaPublicada;
  readonly resumo: AulaResumo;
  readonly cursoId: CursoId;
  readonly moduloId: ModuloId;
  readonly moduloTitulo: string;
  readonly moduloPosicao: number;
  /** Posição da aula no curso inteiro, começando em zero. */
  readonly posicaoNoCurso: number;
}

export interface CursoCatalogo {
  readonly detalhe: CursoDetalhe;
  readonly resumo: CursoResumo;
  readonly aulas: readonly AulaCatalogo[];
}

export interface Catalogo {
  readonly jornadas: readonly Jornada[];
  readonly cursos: ReadonlyMap<CursoId, CursoCatalogo>;
  readonly aulas: ReadonlyMap<AulaId, AulaCatalogo>;
}

const duracaoAula = (aula: AulaSemente): number =>
  aula.formato === "video"
    ? Math.max(1, Math.round((aula.roteiro.length * SEGUNDOS_POR_FALA) / 60))
    : aula.duracaoMinutos;

const publicar = (
  id: AulaId,
  aula: AulaSemente,
  cursoSlug: string,
  blocos: readonly BlocoAula[],
): AulaPublicada => {
  const base = {
    id,
    titulo: aula.titulo,
    resumo: aula.resumo,
    duracaoMinutos: duracaoAula(aula),
    blocos,
  };
  switch (aula.formato) {
    case "texto":
      return { ...base, formato: "texto" };
    case "video":
      return {
        ...base,
        formato: "video",
        video: {
          url: caminhoVideo(cursoSlug),
          legendasUrl: caminhoLegendas(cursoSlug),
          duracaoSegundos: aula.roteiro.length * SEGUNDOS_POR_FALA,
        },
      };
  }
};

const montarCurso = (
  jornadaId: JornadaId,
  curso: CursoSemente,
): CursoCatalogo => {
  const cursoId = cursoIdSchema.parse(`curso-${curso.slug}`);
  const aulas: AulaCatalogo[] = [];
  const modulos = curso.modulos.map((modulo, indiceModulo) => {
    const moduloId = moduloIdSchema.parse(
      `modulo-${curso.slug}-${indiceModulo + 1}`,
    );
    const resumos = modulo.aulas.map((aula) => {
      const aulaId = aulaIdSchema.parse(`aula-${curso.slug}-${aula.slug}`);
      const publicada = publicar(aulaId, aula, curso.slug, aula.blocos);
      const resumo: AulaResumo = {
        id: aulaId,
        titulo: aula.titulo,
        formato: aula.formato,
        duracaoMinutos: publicada.duracaoMinutos,
      };
      aulas.push({
        publicada,
        resumo,
        cursoId,
        moduloId,
        moduloTitulo: modulo.titulo,
        moduloPosicao: indiceModulo + 1,
        posicaoNoCurso: aulas.length,
      });
      return resumo;
    });
    return { id: moduloId, titulo: modulo.titulo, aulas: resumos };
  });

  const formatos: FormatoAula[] = (["video", "texto"] as const).filter(
    (formato) => aulas.some((aula) => aula.resumo.formato === formato),
  );
  const resumo: CursoResumo = {
    id: cursoId,
    jornadaId,
    titulo: curso.titulo,
    subtitulo: curso.subtitulo,
    duracaoMinutos: aulas.reduce(
      (total, aula) => total + aula.resumo.duracaoMinutos,
      0,
    ),
    totalAulas: aulas.length,
    formatos,
  };
  return {
    resumo,
    detalhe: {
      ...resumo,
      descricao: curso.descricao,
      objetivos: curso.objetivos,
      modulos,
    },
    aulas,
  };
};

export const montarCatalogo = (): Catalogo => {
  const jornadas: Jornada[] = [];
  const cursos = new Map<CursoId, CursoCatalogo>();
  const aulas = new Map<AulaId, AulaCatalogo>();
  for (const semente of jornadasSemente) {
    const jornadaId = jornadaIdSchema.parse(`jornada-${semente.pilar}`);
    jornadas.push({
      id: jornadaId,
      pilar: semente.pilar,
      nome: semente.nome,
      tema: semente.tema,
      descricao: semente.descricao,
    });
    for (const cursoSemente of semente.cursos) {
      const curso = montarCurso(jornadaId, cursoSemente);
      cursos.set(curso.resumo.id, curso);
      for (const aula of curso.aulas) aulas.set(aula.resumo.id, aula);
    }
  }
  return { jornadas, cursos, aulas };
};

/** Lista para o gerador de vídeos: o curso e o roteiro da aula de vídeo. */
export const roteirosDeVideo = (): readonly {
  readonly cursoSlug: string;
  readonly cursoTitulo: string;
  readonly pilar: Pilar;
  readonly roteiro: readonly string[];
}[] =>
  jornadasSemente.flatMap((jornada) =>
    jornada.cursos.flatMap((curso) =>
      curso.modulos.flatMap((modulo) =>
        modulo.aulas.flatMap((aula) =>
          aula.formato === "video"
            ? [
                {
                  cursoSlug: curso.slug,
                  cursoTitulo: curso.titulo,
                  pilar: curso.pilar,
                  roteiro: aula.roteiro,
                },
              ]
            : [],
        ),
      ),
    ),
  );
