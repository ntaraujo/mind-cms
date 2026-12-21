import { createRouterClient } from "@orpc/server";

import type { WorkerEnv } from "../../../../alchemy.run";
import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarModelosWorkersAI } from "../../modulos/tutor/modelos";
import type { DependenciasRotasTutor } from "../../modulos/tutor/rotas";

export const criarDependenciasTutor = (
  ai: WorkerEnv["IA_TUTOR"],
  ...privacidade: Parameters<typeof criarRotasPrivacidade>
) => {
  const clientePrivacidade = createRouterClient(
    criarRotasPrivacidade(...privacidade),
    { context: { capacidadeServico: null } },
  );
  return {
    modelos: criarModelosWorkersAI(ai),
    privacidade: () => clientePrivacidade,
  } satisfies Pick<DependenciasRotasTutor, "modelos" | "privacidade">;
};
