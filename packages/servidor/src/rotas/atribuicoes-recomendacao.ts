import type {
  AtribuicoesRecomendacao,
  CursoId,
  JornadaId,
  Origem,
} from "@mind/contrato";

const origemInstitucional = ({
  origem,
  textoVisivel,
}: Pick<
  AtribuicoesRecomendacao["prioridades"][number],
  "origem" | "textoVisivel"
>): Origem => ({
  camada: origem.camada,
  definidaPor:
    origem.tipo === "chaveApi"
      ? "Integração da empresa"
      : origem.camada === "global"
        ? "Configuração da plataforma"
        : "Configuração da empresa",
  textoVisivel,
});

export const projetarAtribuicoesRecomendacao = (
  cursos: readonly {
    readonly cursoId: CursoId;
    readonly jornadaId: JornadaId;
  }[],
  atribuicoes: AtribuicoesRecomendacao,
) => ({
  obrigatorios: atribuicoes.obrigatorios.map((atribuicao) => ({
    cursoId: atribuicao.objeto.cursoId,
    prazo: atribuicao.prazoEm,
    origem: origemInstitucional(atribuicao),
  })),
  prioridades: atribuicoes.prioridades.flatMap((atribuicao) =>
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
  ),
});
