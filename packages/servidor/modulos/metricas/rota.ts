import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { lerDashboard } from "./cache";

export const criarRotaDashboard = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  executar: BancoComContexto["executar"],
) =>
  autenticada(contrato.metricas.dashboard).handler(
    ({ context, input, errors }) => {
      const plataforma = context.papeis.includes("plataforma");
      if (!plataforma) {
        if (!context.papeis.includes("admin")) {
          throw errors.SEM_PERMISSAO();
        }
        if (input.empresaId !== null && input.empresaId !== context.empresaId) {
          throw errors.SEM_PERMISSAO();
        }
      }
      const empresaId =
        input.empresaId === null ? context.empresaId : input.empresaId;
      const visibilidade = plataforma ? "plataforma" : "empresa";
      return Effect.runPromise(
        executar({ empresaId, usuarioId: context.usuarioId }, ({ consultas }) =>
          lerDashboard(consultas, empresaId, input, visibilidade),
        ),
      );
    },
  );
