import {
  registroAuditoriaIdSchema,
  type ContextoServico,
  type EntradaAuditoriaServico,
} from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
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
