import { Cause, Data } from "effect";
import type { EventoDominio } from "@mind/contrato";

export class TitularPerfilRemovido extends Data.TaggedError(
  "TitularPerfilRemovido",
)<{}> {}

export class FatoColetivoRecomendacaoNaoImplementado extends Data.TaggedError(
  "FatoColetivoRecomendacaoNaoImplementado",
)<{
  readonly eventoId: EventoDominio["id"];
  readonly tipo: Extract<
    EventoDominio,
    { tipo: "evento.agendado" | "configuracao.alterada" }
  >["tipo"];
}> {}

export class PrazoRecomendacao extends Data.TaggedError("PrazoRecomendacao")<{
  readonly etapa:
    "vinculo" | "fontes" | "classificacao" | "justificativa" | "operacao";
  readonly causa: Cause.TimeoutError;
}> {}

export class FalhaDependenciaRecomendacao extends Data.TaggedError(
  "FalhaDependenciaRecomendacao",
)<{
  readonly etapa: "vinculo" | "fontes" | "classificacao" | "justificativa";
  readonly causa: Error;
}> {}
