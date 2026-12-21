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
  (
    contexto: ContextoAutenticado,
    signal: AbortSignal,
    escopo: "aulas" | "todas",
  ) =>
    // Fronteira com a composição do roteador, que consome a busca como Promise.
    Effect.runPromise(
      Effect.tryPromise({
        try: () =>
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
      ),
      { signal },
    );
