import type {
  AtuacaoPresencaProgresso,
  AulaId,
  ContextoAutenticado,
  CursoId,
  JornadaId,
  MinhaConfiguracao,
  NomeCertificado,
} from "@mind/contrato";
import { Data, type Effect } from "effect";

/** Fatos públicos necessários à decisão, não uma réplica do catálogo. */
type IdentificacaoAula = {
  readonly id: AulaId;
  readonly duracaoMinutos: number;
};

export type AulaNoProgresso = IdentificacaoAula &
  (
    | { readonly tipo: "texto" | "ao_vivo" }
    | { readonly tipo: "video"; readonly duracaoSegundos: number }
  );

export type CursoNoProgresso = {
  readonly id: CursoId;
  readonly jornadaId: JornadaId;
  readonly titulo: string;
  readonly aulas: readonly AulaNoProgresso[];
};

export type JornadaNoProgresso = {
  readonly id: JornadaId;
  readonly titulo: string;
  readonly cursos: readonly CursoId[];
};

export class FalhaDependenciaProgresso extends Data.TaggedError(
  "FalhaDependenciaProgresso",
)<{
  readonly operacao: string;
  readonly causa: Error;
}> {}

export class ProgressoNaoEncontrado extends Data.TaggedError(
  "ProgressoNaoEncontrado",
)<{ readonly recurso: string }> {}

export class ConclusaoDeAulaSemData extends Data.TaggedError(
  "ConclusaoDeAulaSemData",
)<{
  readonly aulaId: AulaId;
}> {}

export class ConflitoProgresso extends Data.TaggedError("ConflitoProgresso")<{
  readonly motivo: string;
}> {}

type ErroDependencia = FalhaDependenciaProgresso | ProgressoNaoEncontrado;

export type DependenciasProgresso = {
  /** Adaptadores da composição chamam exclusivamente contratos públicos. */
  readonly cursos: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<readonly CursoNoProgresso[], ErroDependencia>;
  readonly curso: (
    contexto: ContextoAutenticado,
    cursoId: CursoId,
  ) => Effect.Effect<CursoNoProgresso, ErroDependencia>;
  readonly aulaPublicada: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<AulaNoProgresso, ErroDependencia>;
  /** Retém pergunta da aula publicada só para o diário privado, não para conclusão. */
  readonly aula: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<
    {
      readonly cursoId: CursoId;
      readonly jornadaId: JornadaId;
      readonly perguntaReflexao: string | null;
    },
    ErroDependencia
  >;
  readonly jornada: (
    contexto: ContextoAutenticado,
    jornadaId: JornadaId,
  ) => Effect.Effect<JornadaNoProgresso, ErroDependencia>;
  readonly mascararTexto: (
    contexto: ContextoAutenticado,
    texto: string,
  ) => Effect.Effect<string, ErroDependencia>;
  readonly consentiuTemasReflexao: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<boolean, ErroDependencia>;
  readonly nomeParaSelo: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<string, ErroDependencia>;
  readonly configuracao: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<
    Pick<MinhaConfiguracao, "metaSemanalPadrao" | "limiteConclusaoVideo">,
    ErroDependencia
  >;
};

/** Portas obrigatórias do consumidor de fatos, não do roteador HTTP.
 * Identidade possui o vínculo ativo e o nome. Conteúdo possui o recorte publicado.
 */
export type DependenciasPresencaProgresso = {
  readonly verificarVinculoAtivo: (
    atuacao: AtuacaoPresencaProgresso,
  ) => Effect.Effect<boolean, ErroDependencia>;
  readonly nomeParaSelo: (
    atuacao: AtuacaoPresencaProgresso,
  ) => Effect.Effect<NomeCertificado, ErroDependencia>;
  readonly cursoPublicado: (
    atuacao: AtuacaoPresencaProgresso,
    cursoId: CursoId,
  ) => Effect.Effect<CursoNoProgresso, ErroDependencia>;
  readonly jornadaPublicada: (
    atuacao: AtuacaoPresencaProgresso,
    jornadaId: JornadaId,
  ) => Effect.Effect<JornadaNoProgresso, ErroDependencia>;
};
