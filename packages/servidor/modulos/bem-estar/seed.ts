import type { EmpresaId, QuestionarioBemEstar } from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { bemEstarQuestionarios } from "./schema";

/** Capacidade de carga inicial para a composi├º├úo do seed #26, sem rota HTTP. */
export const gravarQuestionarioBemEstarDemonstracao = (
  transacao: TransacaoComContexto,
  empresaId: EmpresaId,
  questionario: QuestionarioBemEstar,
) =>
  Effect.gen(function* () {
    yield* transacao.consultas
      .insert(bemEstarQuestionarios)
      .values({ empresaId, questionario })
      .onConflictDoUpdate({
        target: bemEstarQuestionarios.empresaId,
        set: { questionario },
      });
  });
