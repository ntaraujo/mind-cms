import { Effect } from "effect";

import {
  aulas,
  certificados,
  matriculas,
  reflexoes,
} from "../../servidor/modulos/progresso/schema";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";
import type { montarHistoriaDemonstracao } from "./historia";
import type { projetarCertificadosDemonstracao } from "./certificados";

export const gravarProgressoDemonstracao = (
  transacao: TransacaoComContexto,
  progresso: Awaited<
    ReturnType<typeof montarHistoriaDemonstracao>
  >["progresso"][number],
  certificadosHistoricos: ReturnType<typeof projetarCertificadosDemonstracao>,
) =>
  Effect.gen(function* () {
    yield* transacao.consultas
      .insert(matriculas)
      .values(progresso.linhaMatricula);
    for (const aula of progresso.aulas) {
      if (aula.linha !== null) {
        yield* transacao.consultas.insert(aulas).values(aula.linha);
      }
    }
    for (const certificado of certificadosHistoricos) {
      yield* transacao.consultas.insert(certificados).values(certificado);
    }
  });

export const gravarReflexoesIndividuais = (
  transacao: TransacaoComContexto,
  reflexoesIndividuais: Awaited<
    ReturnType<typeof montarHistoriaDemonstracao>
  >["reflexoesIndividuais"]["itens"],
) =>
  Effect.gen(function* () {
    for (const reflexao of reflexoesIndividuais) {
      yield* transacao.consultas.insert(reflexoes).values(reflexao);
    }
  });
