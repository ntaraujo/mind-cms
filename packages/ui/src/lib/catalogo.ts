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

/**
 * Junta, na ordem de `itens`, cada item que cita um curso ao curso e à
 * jornada do catálogo. É uma junção: a tela não confere se o módulo que
 * citou o curso concorda com o que o Conteúdo devolveu (§2.3); mostra o que
 * os dois devolveram em comum.
 */
export const juntarAoCatalogo = <
  T extends { readonly cursoId: CursoId },
  C extends { readonly id: CursoId },
  J,
>(
  itens: readonly T[],
  jornadas: readonly { readonly jornada: J; readonly cursos: readonly C[] }[],
): readonly { readonly item: T; readonly curso: C; readonly jornada: J }[] =>
  itens.flatMap((item) =>
    jornadas.flatMap(({ jornada, cursos }) =>
      cursos
        .filter((curso) => curso.id === item.cursoId)
        .map((curso) => ({ item, curso, jornada })),
    ),
  );

/**
 * `progresso.meu` lista só os cursos com matrícula. Um curso que não está ali
 * é um curso sem matrícula, e a tela mostra isso como "Não iniciado" (`null`).
 */
export const avancoDoCurso = (
  progresso: MeuProgresso,
  cursoId: CursoId,
): AvancoCurso | null => {
  const curso = progresso.cursos.find((item) => item.cursoId === cursoId);
  if (curso === undefined) return null;
  return { concluidas: curso.aulasConcluidas, total: curso.totalAulas };
};
