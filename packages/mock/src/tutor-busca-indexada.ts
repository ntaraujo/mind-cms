import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type { criarComposicaoIndiceTutorMock } from "./tutor-indice-composicao";

export const criarBuscaIndexadaTutorMock =
  (
    indice: Pick<
      ReturnType<typeof criarComposicaoIndiceTutorMock>,
      "buscarFontes"
    >,
    clienteDaSessao: (
      contexto: ContextoAutenticado,
    ) => Pick<ClienteContrato["conteudoVersoes"], "fontesAutorizadas">,
  ) =>
  (contexto: ContextoAutenticado, escopo: "aulas" | "todas") =>
    // Fronteira com o cliente do contrato (oRPC, que só fala Promise); a
    // interrupção do efeito aborta a chamada.
    Effect.tryPromise({
      try: (signal) =>
        clienteDaSessao(contexto).fontesAutorizadas(undefined, { signal }),
      // A rejeição do cliente segue intacta para quem chama.
      catch: (causa): unknown => causa,
    }).pipe(
      Effect.flatMap((autorizadas) =>
        indice
          .buscarFontes(
            escopo === "aulas"
              ? { aulas: autorizadas.aulas, documentos: [] }
              : autorizadas,
          )
          .pipe(
            Effect.match({
              onFailure: (causa) => ({ tipo: "falha" as const, causa }),
              onSuccess: (fontes) => ({
                tipo: "sucesso" as const,
                fontes,
                aulasAutorizadas: autorizadas.aulas,
              }),
            }),
          ),
      ),
    );
