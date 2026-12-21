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
  async (
    contexto: ContextoAutenticado,
    signal: AbortSignal,
    escopo: "aulas" | "todas",
  ) => {
    const autorizadas = await clienteDaSessao(contexto).fontesAutorizadas(
      undefined,
      { signal },
    );
    signal.throwIfAborted();
    return Effect.runPromise(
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
    );
  };
