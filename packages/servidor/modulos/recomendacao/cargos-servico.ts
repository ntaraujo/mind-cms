import type { ContextoAutenticado } from "@mind/contrato";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";

import { cargosAdministrativosContrato } from "@mind/contrato";
import type { BancoComContexto } from "../../src/banco/servico";
import {
  criarDefinidores,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import { recomendacaoPerfis } from "./schema";

export const criarRotaCargosAdministrativos = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
) =>
  criarDefinidores(resolver)
    .autenticada(cargosAdministrativosContrato)
    .handler(async ({ context, input, signal }) => {
      await autorizar(
        context,
        "recomendacao.cargosAdministrativos",
        context.papeis.includes("admin"),
      );
      return Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const banco = yield* abrirBanco;
            const linhas = yield* banco.executar(context, (tx) =>
              tx.consultas
                .select({
                  usuarioId: recomendacaoPerfis.usuarioId,
                  perfil: recomendacaoPerfis.perfil,
                })
                .from(recomendacaoPerfis)
                .where(
                  and(
                    eq(recomendacaoPerfis.empresaId, context.empresaId),
                    inArray(recomendacaoPerfis.usuarioId, input.usuarios),
                  ),
                ),
            );
            return linhas.map(({ usuarioId, perfil }) => ({
              usuarioId,
              cargo: perfil.cargo,
            }));
          }),
        ),
        { signal },
      );
    });
