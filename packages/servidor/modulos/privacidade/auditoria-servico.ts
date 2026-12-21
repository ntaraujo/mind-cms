import {
  registrarAuditoriaServicoContrato,
  registroAuditoriaIdSchema,
  type ContextoServico,
  type EntradaAuditoriaServico,
} from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type BancoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { registrosAuditoria } from "./schema";

export const registrarAuditoriaServico = (
  contexto: ContextoServico,
  entrada: EntradaAuditoriaServico,
) =>
  Effect.gen(function* () {
    const empresaId = contexto.fato.empresa;
    if (empresaId === null) return yield* Effect.fail("sem_empresa");
    const banco = yield* ServicoBanco;
    yield* banco.executar({ empresaId, usuarioId: null }, (tx) =>
      tx.consultas.insert(registrosAuditoria).values({
        id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
        empresaId,
        usuarioId: null,
        acao: entrada.acao,
        recurso: entrada.recurso,
        origem: "servico",
        servico: contexto.servico,
        fatoId: contexto.fato.id,
        ocorridoEm: new Date(),
      }),
    );
  });

export const criarRotaAuditoriaServico = (
  definidores: ReturnType<typeof criarDefinidores>,
  banco: BancoComContexto,
) =>
  definidores
    .comServico(registrarAuditoriaServicoContrato)
    .handler(({ context, input, errors }) =>
      Effect.runPromise(
        registrarAuditoriaServico(context, input).pipe(
          Effect.mapError((cause) =>
            cause === "sem_empresa"
              ? errors.AUDITORIA_SERVICO_SEM_EMPRESA({ cause })
              : errors.AUDITORIA_SERVICO_INDISPONIVEL({ cause }),
          ),
          Effect.provideService(ServicoBanco, banco),
        ),
      ),
    );
