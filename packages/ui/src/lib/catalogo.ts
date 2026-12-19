import type {
  CursoId,
  CursoResumo,
  Jornada,
  MeuProgresso,
} from "@mind/contrato";

import type { AvancoCurso } from "../componentes/curso";

export interface CursoComJornada {
  readonly curso: CursoResumo;
  readonly jornada: Jornada;
}

/** Junta, na tela, o que dois módulos donos devolvem: Conteúdo e Progresso. */
export const indexarCatalogo = (
  jornadas: readonly {
    readonly jornada: Jornada;
    readonly cursos: readonly CursoResumo[];
  }[],
): ReadonlyMap<CursoId, CursoComJornada> =>
  new Map(
    jornadas.flatMap(({ jornada, cursos }) =>
      cursos.map((curso): [CursoId, CursoComJornada] => [
        curso.id,
        { curso, jornada },
      ]),
    ),
  );

export const indexarAvanco = (
  progresso: MeuProgresso,
): ReadonlyMap<CursoId, AvancoCurso> =>
  new Map(
    progresso.cursos.map((curso): [CursoId, AvancoCurso] => [
      curso.cursoId,
      { concluidas: curso.aulasConcluidas, total: curso.totalAulas },
    ]),
  );
