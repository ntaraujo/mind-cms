import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { exigir, type criarDefinidores } from "../../src/rotas/contexto";
import { lerDashboard } from "./cache";

export const criarRotaDashboard = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  executar: BancoComContexto["executar"],
) =>
  autenticada(contrato.metricas.dashboard).handler(
    ({ context, input, errors }) => {
      const plataforma = context.papeis.includes("plataforma");
      const empresaId =
        input.empresaId === null ? context.empresaId : input.empresaId;
      const visibilidade = plataforma ? "plataforma" : "empresa";
      return Effect.runPromise(
        exigir(
          plataforma ||
            (context.papeis.includes("admin") &&
              empresaId === context.empresaId),
          () => errors.SEM_PERMISSAO(),
        ).pipe(
          Effect.andThen(
            executar(
              { empresaId, usuarioId: context.usuarioId },
              ({ consultas }) =>
                lerDashboard(consultas, empresaId, input, visibilidade),
            ),
          ),
        ),
      );
    },
  );
