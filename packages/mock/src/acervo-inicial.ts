import { Effect } from "effect";

import { criarAcervoMock } from "./conteudo-dados";

export const lerAcervoInicial = (
  ...entrada: Parameters<typeof criarAcervoMock>
) =>
  criarAcervoMock(...entrada).pipe(
    Effect.map((acervo) => ({
      jornadas: [...acervo.jornadas.values()],
      cursos: [...acervo.cursos.values()],
      modulos: [...acervo.modulos.values()],
      aulas: [...acervo.aulas.values()],
      documentos: [...acervo.documentos.values()],
      publicacoesAula: acervo.publicacoesIniciais.aulas,
      publicacoesDocumento: acervo.publicacoesIniciais.documentos,
    })),
  );
