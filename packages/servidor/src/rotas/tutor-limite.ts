import type { ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type { WorkerEnv } from "../../../../alchemy.run";
import { FalhaFronteiraTutor } from "../../modulos/tutor/fluxo";

export const criarLimiteTutor =
  (limite: WorkerEnv["LIMITE_TUTOR"]) => (contexto: ContextoAutenticado) =>
    Effect.tryPromise({
      try: () => limite.limit({ key: contexto.usuarioId }),
      catch: (causa) => new FalhaFronteiraTutor({ fronteira: "limite", causa }),
    }).pipe(Effect.map(({ success }) => success));
