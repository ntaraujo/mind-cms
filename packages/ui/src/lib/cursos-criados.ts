import type { CursoId, JornadaId } from "@mind/contrato";

/**
 * Os cursos criados nesta aba, com a jornada em que nasceram. A lista de
 * cursos e jornadas pagina pelo id, então um curso novo pode cair numa página
 * que ainda não foi lida; com esta lembrança, a lista lê as páginas da jornada
 * até ele aparecer. Vive no contexto do roteador, como a fila do progresso do
 * vídeo, e some quando a aba fecha.
 */
export const criarCursosCriados = () => {
  const criados = new Map<CursoId, JornadaId>();
  return {
    lembrar: (cursoId: CursoId, jornadaId: JornadaId) => {
      criados.set(cursoId, jornadaId);
    },
    daJornada: (jornadaId: JornadaId): readonly CursoId[] =>
      [...criados]
        .filter(([, jornada]) => jornada === jornadaId)
        .map(([cursoId]) => cursoId),
  };
};

export type CursosCriados = ReturnType<typeof criarCursosCriados>;
