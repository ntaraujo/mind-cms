import type {
  AtribuicoesRecomendacao,
  JornadaComCursos,
  ProgressoRecomendacao,
  Origem,
} from "./index";

export const projetarFontesRecomendacao = (
  jornadas: readonly JornadaComCursos[],
  atribuicoes: AtribuicoesRecomendacao,
  matriculas: readonly Pick<
    ProgressoRecomendacao["matriculas"][number],
    "cursoId" | "concluidaEm"
  >[],
) => {
  const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const cursos = jornadas
    .flatMap(({ jornada, cursos }) =>
      cursos.map((curso) => ({
        cursoId: curso.id,
        jornadaId: jornada.id,
        pilar: jornada.pilar,
        titulo: curso.titulo,
      })),
    )
    .sort(
      (a, b) =>
        comparar(a.jornadaId, b.jornadaId) ||
        comparar(a.titulo, b.titulo) ||
        comparar(a.cursoId, b.cursoId),
    )
    .map(({ titulo: _titulo, ...curso }) => curso);
  const origemInstitucional = ({
    origem,
    textoVisivel,
  }: Pick<
    AtribuicoesRecomendacao["prioridades"][number],
    "origem" | "textoVisivel"
  >) =>
    ({
      camada: origem.camada,
      definidaPor:
        origem.tipo === "chaveApi"
          ? "Integração da empresa"
          : origem.camada === "global"
            ? "Configuração da plataforma"
            : "Configuração da empresa",
      textoVisivel,
    }) satisfies Origem;
  const obrigatorios = atribuicoes.obrigatorios.map((atribuicao) => ({
    cursoId: atribuicao.objeto.cursoId,
    prazo: atribuicao.prazoEm,
    origem: origemInstitucional(atribuicao),
  }));
  const prioridades = atribuicoes.prioridades.flatMap((atribuicao) =>
    cursos
      .filter((curso) =>
        atribuicao.objeto.tipo === "curso"
          ? curso.cursoId === atribuicao.objeto.cursoId
          : curso.jornadaId === atribuicao.objeto.jornadaId,
      )
      .map(({ cursoId }) => ({
        cursoId,
        prioridade: atribuicao.prioridade,
        origem: origemInstitucional(atribuicao),
      })),
  );
  const iniciados = new Set(matriculas.map(({ cursoId }) => cursoId));
  const concluidos = new Set(
    matriculas.flatMap(({ cursoId, concluidaEm }) =>
      concluidaEm === null ? [] : [cursoId],
    ),
  );
  return { cursos, obrigatorios, prioridades, iniciados, concluidos };
};
