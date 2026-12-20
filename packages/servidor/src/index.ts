import { Context } from "effect";

import type { ContextoAutenticado, ContextoChaveApi } from "@mind/contrato";

export class ServicoContextoAutenticado extends Context.Service<
  ServicoContextoAutenticado,
  ContextoAutenticado
>()("@mind/servidor/contexto-autenticado") {}

export class ServicoContextoChaveApi extends Context.Service<
  ServicoContextoChaveApi,
  ContextoChaveApi
>()("@mind/servidor/contexto-chave-api") {}

export { criarRouterComProgresso } from "./rotas";
export {
  criarServicoProgresso,
  resolverLimiteVideoPadrao,
} from "../modulos/progresso/servico";
export type { DependenciasProgresso } from "../modulos/progresso/dependencias";
export { consumirEventosComProgresso } from "./eventos/composicao-progresso";
