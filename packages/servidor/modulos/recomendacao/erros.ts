import { Cause, Data } from "effect";

export class PrazoRecomendacao extends Data.TaggedError("PrazoRecomendacao")<{
  readonly etapa: "vinculo" | "fontes" | "classificacao" | "justificativa";
  readonly causa: Cause.TimeoutError;
}> {}

export class FalhaDependenciaRecomendacao extends Data.TaggedError(
  "FalhaDependenciaRecomendacao",
)<{
  readonly etapa: "vinculo" | "fontes" | "classificacao" | "justificativa";
  readonly causa: Error;
}> {}
