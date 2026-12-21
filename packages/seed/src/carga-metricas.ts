import { eventoDominioIdSchema, type EmpresaId } from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  apagarDashboard,
  serializarDashboard,
} from "../../servidor/modulos/metricas/cache";
import {
  metricasConclusoesAula,
  metricasConclusoesCurso,
  metricasIniciosAula,
  metricasInscricoes,
  metricasMatriculas,
  metricasPresencas,
} from "../../servidor/modulos/metricas/schema";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";
import type { montarHistoriaDemonstracao } from "./historia";

export class ReferenciaAgendaAusente extends Data.TaggedError(
  "ReferenciaAgendaAusente",
)<{
  readonly tipo: "evento" | "sessao";
  readonly id: string;
}> {}

// Identidade do fato da carga, conforme #26/7909399706; não representa envelope.
const idProjecao = (tipo: string, chave: readonly string[]) =>
  eventoDominioIdSchema.parse(JSON.stringify(["demonstracao", tipo, ...chave]));

export const montarMetricasDemonstracao = (
  historia: Awaited<ReturnType<typeof montarHistoriaDemonstracao>>,
  empresaId: EmpresaId,
) =>
  Effect.gen(function* () {
    const matriculas: (typeof metricasMatriculas.$inferInsert)[] = [];
    const inicios: (typeof metricasIniciosAula.$inferInsert)[] = [];
    const conclusoesAula: (typeof metricasConclusoesAula.$inferInsert)[] = [];
    const conclusoesCurso: (typeof metricasConclusoesCurso.$inferInsert)[] = [];
    const inscricoes: (typeof metricasInscricoes.$inferInsert)[] = [];
    const presencas: (typeof metricasPresencas.$inferInsert)[] = [];

    for (const progresso of historia.progresso) {
      if (progresso.empresaId !== empresaId) continue;
      const { matricula, usuarioId, jornadaId } = progresso;
      const chave = [empresaId, matricula.id];
      const comum = {
        empresaId,
        alunoId: usuarioId,
        cursoId: matricula.cursoId,
        jornadaId,
      };
      matriculas.push({
        ...comum,
        id: idProjecao("matricula", chave),
        matriculaId: matricula.id,
        criadaEm: matricula.matriculadoEm,
      });
      if (matricula.concluidaEm !== null) {
        conclusoesCurso.push({
          ...comum,
          id: idProjecao("conclusao-curso", chave),
          concluidoEm: matricula.concluidaEm,
        });
      }
      for (const [indice, aula] of progresso.aulas.entries()) {
        const chaveAula = [...chave, aula.progresso.aulaId];
        const dadosAula = {
          ...comum,
          aulaId: aula.progresso.aulaId,
          ordemAula: indice + 1,
        };
        if (aula.iniciadaEm !== null) {
          inicios.push({
            ...dadosAula,
            id: idProjecao("inicio-aula", chaveAula),
            iniciadaEm: aula.iniciadaEm,
          });
        }
        if (aula.concluidaEm !== null) {
          conclusoesAula.push({
            ...dadosAula,
            id: idProjecao("conclusao-aula", chaveAula),
            concluidaEm: aula.concluidaEm,
          });
        }
      }
    }

    for (const inscricao of historia.agenda.inscricoes) {
      if (inscricao.empresaId !== empresaId) continue;
      const evento = historia.agenda.eventos.find(
        (item) => item.id === inscricao.eventoId,
      );
      if (evento === undefined) {
        return yield* new ReferenciaAgendaAusente({
          tipo: "evento",
          id: inscricao.eventoId,
        });
      }
      inscricoes.push({
        id: idProjecao("inscricao", [
          empresaId,
          inscricao.eventoId,
          inscricao.usuarioId,
        ]),
        empresaId,
        eventoId: inscricao.eventoId,
        jornadaId: evento.jornadaId,
        alunoId: inscricao.usuarioId,
        confirmadaEm: inscricao.confirmadoEm,
      });
    }

    for (const registro of historia.agenda.presencas) {
      if (registro.empresaId !== empresaId) continue;
      const sessao = historia.agenda.sessoes.find(
        (item) => item.id === registro.presenca.sessaoId,
      );
      if (sessao === undefined) {
        return yield* new ReferenciaAgendaAusente({
          tipo: "sessao",
          id: registro.presenca.sessaoId,
        });
      }
      presencas.push({
        id: idProjecao("presenca", [
          empresaId,
          registro.presenca.sessaoId,
          registro.usuarioId,
        ]),
        empresaId,
        eventoId: sessao.eventoId,
        jornadaId: sessao.jornadaId,
        alunoId: registro.usuarioId,
        registradaEm: registro.presenca.registradaEm,
      });
    }

    return {
      matriculas,
      inicios,
      conclusoesAula,
      conclusoesCurso,
      inscricoes,
      presencas,
    };
  });

export const carregarMetricasDemonstracao = (
  tx: TransacaoComContexto,
  historia: Awaited<ReturnType<typeof montarHistoriaDemonstracao>>,
  empresaId: EmpresaId,
) =>
  Effect.gen(function* () {
    const projecoes = yield* montarMetricasDemonstracao(historia, empresaId);
    yield* serializarDashboard(tx.consultas, empresaId);
    for (const linha of projecoes.matriculas)
      yield* tx.consultas.insert(metricasMatriculas).values(linha);
    for (const linha of projecoes.inicios)
      yield* tx.consultas.insert(metricasIniciosAula).values(linha);
    for (const linha of projecoes.conclusoesAula)
      yield* tx.consultas.insert(metricasConclusoesAula).values(linha);
    for (const linha of projecoes.conclusoesCurso)
      yield* tx.consultas.insert(metricasConclusoesCurso).values(linha);
    for (const linha of projecoes.inscricoes)
      yield* tx.consultas.insert(metricasInscricoes).values(linha);
    for (const linha of projecoes.presencas)
      yield* tx.consultas.insert(metricasPresencas).values(linha);
    yield* apagarDashboard(tx.consultas, empresaId);
  });
