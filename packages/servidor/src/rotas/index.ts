import type { ContextoAutenticado } from "@mind/contrato";
import {
  criarBordaIdentidade,
  rotasIdentidade,
} from "../../modulos/identidade/rotas";

import {
  criarRotasConteudo,
  type DependenciasConteudo,
} from "../../modulos/conteudo/rotas";
import { criarDefinidores } from "./contexto";

import type { PublicadorEventos } from "../eventos/publicador";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  conteudo: DependenciasConteudo,
) => ({
  ...criarRotasConteudo(criarDefinidores(borda.resolver).autenticada, conteudo),
  identidade: rotasIdentidade(borda, publicador, autorizar),
});
