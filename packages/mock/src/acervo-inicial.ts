import { criarAcervoMock } from "./conteudo-dados";

export const lerAcervoInicial = (
  ...entrada: Parameters<typeof criarAcervoMock>
) => {
  const acervo = criarAcervoMock(...entrada);
  return {
    jornadas: [...acervo.jornadas.values()],
    cursos: [...acervo.cursos.values()],
    modulos: [...acervo.modulos.values()],
    aulas: [...acervo.aulas.values()],
    documentos: [...acervo.documentos.values()],
    publicacoesAula: acervo.publicacoesIniciais.aulas,
    publicacoesDocumento: acervo.publicacoesIniciais.documentos,
  };
};
