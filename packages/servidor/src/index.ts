import { Context } from "effect";

import type { ContextoAutenticado, ContextoChaveApi } from "@mind/contrato";

export {
  criarComposicaoCargaMidiaLocal,
  prepararArmazenamentoMidiaLocal,
  prepararEnvioMidiaLocal,
} from "./carga/midia-local";

export class ServicoContextoAutenticado extends Context.Service<
  ServicoContextoAutenticado,
  ContextoAutenticado
>()("@mind/servidor/contexto-autenticado") {}

export class ServicoContextoChaveApi extends Context.Service<
  ServicoContextoChaveApi,
  ContextoChaveApi
>()("@mind/servidor/contexto-chave-api") {}
