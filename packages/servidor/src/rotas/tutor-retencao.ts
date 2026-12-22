import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import { FalhaFronteiraTutor } from "../../modulos/tutor/fluxo";
import type { DependenciasRotasTutor } from "../../modulos/tutor/rotas";

export const criarLeituraRetencaoTutor = (
  clienteDaRequisicao: (
    contexto: ContextoAutenticado,
  ) => Pick<ClienteContrato["empresas"], "configuracao">,
) =>
  ({
    retencaoMs: (contexto) =>
      Effect.tryPromise({
        try: (signal) =>
          clienteDaRequisicao(contexto).configuracao(undefined, { signal }),
        catch: (causa) =>
          new FalhaFronteiraTutor({ fronteira: "retencao", causa }),
      }).pipe(
        Effect.timeoutOrElse({
          duration: "15 seconds",
          orElse: () =>
            Effect.fail(
              new FalhaFronteiraTutor({
                fronteira: "retencao",
                causa: new Error("Prazo da leitura de retenção esgotado"),
              }),
            ),
        }),
        Effect.map(({ retencao }) => retencao.conversasTutorDias * 86_400_000),
      ),
  }) satisfies Pick<DependenciasRotasTutor, "retencaoMs">;

