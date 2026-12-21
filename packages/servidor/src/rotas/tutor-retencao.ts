import type { ClienteContrato, ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type { WorkerEnv } from "../../../../alchemy.run";
import { FalhaFronteiraTutor } from "../../modulos/tutor/fluxo";
import type { AgendamentoRetencaoTutor } from "../../modulos/tutor/portas";
import {
  agendarRetencaoTutor,
  cancelarRetencaoTutor,
} from "../../modulos/tutor/retencao";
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

export const criarAgendaRetencaoTutor = (agenda: WorkerEnv["AGENDA"]) => ({
  agendarAposConfirmacao: (registro: AgendamentoRetencaoTutor) =>
    agendarRetencaoTutor(agenda, registro),
  cancelarRetencao: (
    contexto: ContextoAutenticado,
    conversaId: Parameters<DependenciasRotasTutor["cancelarRetencao"]>[1],
  ) =>
    cancelarRetencaoTutor(agenda, {
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      conversaId,
    }),
});
