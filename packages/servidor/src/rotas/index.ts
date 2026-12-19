import type { ContextoAutenticado } from "@mind/contrato";
import {
  criarBordaIdentidade,
  rotasIdentidade,
} from "../../modulos/identidade/rotas";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
) => ({
  identidade: rotasIdentidade(borda, autorizar),
});
