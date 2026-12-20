import {
  questionarioBemEstarDemonstracao,
  type EmpresaId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { bemEstarQuestionarios } from "./schema";

/** Capacidade de carga inicial para a composição do seed #26, sem rota HTTP. */
export const gravarQuestionarioBemEstarDemonstracao = (
  transacao: TransacaoComContexto,
  empresaId: EmpresaId,
) =>
  Effect.gen(function* () {
    yield* transacao.consultas
      .insert(bemEstarQuestionarios)
      .values({ empresaId, questionario: questionarioBemEstarDemonstracao })
      .onConflictDoUpdate({
        target: bemEstarQuestionarios.empresaId,
        set: { questionario: questionarioBemEstarDemonstracao },
      });
  });
