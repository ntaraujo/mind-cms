import type { ContextoAutenticado } from "@mind/contrato";
import {
  criarBordaIdentidade,
  rotasIdentidade,
  type ResolverExclusaoTitular,
} from "../../modulos/identidade/rotas";
import type { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores } from "./contexto";

import type { PublicadorEventos } from "../eventos/publicador";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  resolverExclusao: ResolverExclusaoTitular,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  abrirBanco: Effect.Effect<BancoComContexto>,
) => ({
  identidade: rotasIdentidade(borda, publicador, resolverExclusao, autorizar),
  empresas: criarRotasEmpresas(
    criarDefinidores(borda.resolver).autenticada,
    abrirBanco,
  ),
});
