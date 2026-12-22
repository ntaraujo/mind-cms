import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";

import { cargosAdministrativosContrato, marcaAuditoria } from "@mind/contrato";
import type { BancoComContexto } from "../../src/banco/servico";
import {
  criarDefinidores,
  type AutorizarAcesso,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import { recomendacaoPerfis } from "./schema";

export const criarRotaCargosAdministrativos = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
  autorizar: AutorizarAcesso,
) =>
  criarDefinidores(resolver, abrirBanco)
    .autenticada(cargosAdministrativosContrato)
    .handler(({ context, input, signal }) =>
      Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            yield* autorizar(
              context,
              cargosAdministrativosContrato[marcaAuditoria],
              context.papeis.includes("admin"),
            );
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
      ),
    );
