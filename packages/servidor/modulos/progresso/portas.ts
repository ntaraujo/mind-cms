import type {
  AulaId,
  ContextoAutenticado,
  CursoId,
  CursorPagina,
  MetaSemanal,
  MeuProgresso,
  PaginaEntrada,
  ProgressoAula,
  ProgressoCurso,
  ProgressoDoAluno,
  ProgressoRecomendacao,
  Reflexao,
  ResultadoAcaoProgresso,
  SeloPublico,
  TrechoAssistido,
  UsuarioId,
} from "@mind/contrato";
import { Data, type Effect } from "effect";

export class FalhaProgresso extends Data.TaggedError("FalhaProgresso")<{
  readonly tipo: "nao_encontrado" | "sem_permissao" | "conflito" | "interno";
  readonly causa: Error;
}> {}

export interface OperacoesProgresso {
  readonly matricular: (
    contexto: ContextoAutenticado,
    cursoId: CursoId,
  ) => Effect.Effect<ProgressoCurso, FalhaProgresso>;
  readonly meu: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<MeuProgresso, FalhaProgresso>;
  readonly minhasReflexoes: (
    contexto: ContextoAutenticado,
    aulaId: AulaId | null,
    pagina: PaginaEntrada,
  ) => Effect.Effect<
    {
      readonly itens: readonly Reflexao[];
      readonly proximoCursor: CursorPagina | null;
    },
    FalhaProgresso
  >;
  readonly paraRecomendacao: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<ProgressoRecomendacao, FalhaProgresso>;
  readonly doAluno: (
    contexto: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<ProgressoDoAluno, FalhaProgresso>;
  readonly doCurso: (
    contexto: ContextoAutenticado,
    cursoId: CursoId,
  ) => Effect.Effect<ProgressoCurso, FalhaProgresso>;
  readonly daAula: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<ProgressoAula, FalhaProgresso>;
  readonly concluirAulaTexto: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<ResultadoAcaoProgresso, FalhaProgresso>;
  readonly registrarAvancoVideo: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
    posicaoSegundos: number,
    trechos: readonly TrechoAssistido[],
  ) => Effect.Effect<ResultadoAcaoProgresso, FalhaProgresso>;
  readonly enviarReflexao: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
    texto: string,
  ) => Effect.Effect<Reflexao, FalhaProgresso>;
  readonly definirMetaSemanal: (
    contexto: ContextoAutenticado,
    aulasPorSemana: number,
  ) => Effect.Effect<MetaSemanal, FalhaProgresso>;
  readonly selo: (
    codigoSelo: string,
  ) => Effect.Effect<SeloPublico, FalhaProgresso>;
}
