import type { ClienteContrato, EmpresaId } from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import { criarRotasConteudo } from "../../modulos/conteudo/rotas";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";
import { criarDefinidores } from "./contexto";

export const comporRotasCatalogo = (
  definidores: ReturnType<typeof criarDefinidores>,
  midia: DependenciasMidia,
  qr: DependenciasAoVivo["qr"],
) => {
  const { autenticada } = definidores;
  const resolverPacote: Parameters<
    typeof criarRotasConteudo
  >[1]["resolverPacote"] = (contexto) => {
    // Conteúdo e Eventos usam a operação pública de Empresas com o contexto da sessão.
    const { autenticada } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
    });
    const empresas = createRouterClient(
      criarRotasEmpresas(autenticada, midia.abrirBanco),
    );
    return Effect.tryPromise({
      try: async () => (await empresas.configuracao()).pacote,
      catch: (cause) =>
        cause instanceof Error
          ? cause
          : new Error("Falha na leitura do pacote de Empresas", { cause }),
    });
  };
  const empresas = criarRotasEmpresas(autenticada, midia.abrirBanco);
  const clienteEmpresas: ClienteContrato["empresas"] =
    createRouterClient(empresas);
  const resolverEmpresa = (empresaId: EmpresaId) =>
    Effect.tryPromise({
      try: () => clienteEmpresas.existe({ empresaId }),
      catch: (cause) =>
        new Error("Falha na consulta da empresa selecionada", { cause }),
    });
  const rotasMidia = criarRotasMidia(autenticada, midia, resolverEmpresa);
  const clienteMidia = createRouterClient(rotasMidia);
  const eventosAoVivo = criarRotasAoVivo(definidores, {
    banco: midia.abrirBanco,
    qr,
    resolverEmpresa,
    resolverPacote,
    verificarGravacao: (entrada) =>
      Effect.tryPromise({
        try: () => clienteMidia.verificarGravacao(entrada),
        catch: (cause) =>
          cause instanceof Error
            ? cause
            : new Error("Falha ao confirmar gravação em Mídia", { cause }),
      }),
  });
  return {
    ...criarRotasConteudo(autenticada, {
      abrirBanco: midia.abrirBanco,
      resolverPacote,
      eventos: createRouterClient(eventosAoVivo),
    }),
    empresas,
    eventosAoVivo,
    midia: rotasMidia,
  };
};
