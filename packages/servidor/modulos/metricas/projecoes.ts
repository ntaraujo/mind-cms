import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { apagarDashboard, serializarDashboard } from "./cache";
import {
  metricasConclusoesAula,
  metricasConclusoesCurso,
  metricasIniciosAula,
  metricasInscricoes,
  metricasMatriculas,
  metricasPresencas,
  metricasRespostasTutor,
} from "./schema";
import type { TransacaoMetricas } from "./transacao";

type EventoDashboard = Extract<
  EventoDominio,
  {
    tipo:
      | "matricula.criada"
      | "aula.iniciada"
      | "aula.concluida"
      | "curso.concluido"
      | "presenca.registrada"
      | "inscricao.confirmada";
  }
>;

const inserirFato = (tx: TransacaoMetricas, evento: EventoDashboard) => {
  const { usuarioId } = evento.payload;
  const chave = {
    id: evento.id,
    empresaId: evento.empresa,
    alunoId: usuarioId,
  };
  switch (evento.tipo) {
    case "matricula.criada":
      return tx
        .insert(metricasMatriculas)
        .values({
          ...chave,
          matriculaId: evento.payload.matriculaId,
          cursoId: evento.payload.cursoId,
          jornadaId: evento.payload.jornadaId,
          criadaEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasMatriculas.id })
        .returning({ id: metricasMatriculas.id });
    case "aula.iniciada":
      return tx
        .insert(metricasIniciosAula)
        .values({
          ...chave,
          cursoId: evento.payload.cursoId,
          jornadaId: evento.payload.jornadaId,
          aulaId: evento.payload.aulaId,
          ordemAula: evento.payload.ordemAula,
          iniciadaEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasIniciosAula.id })
        .returning({ id: metricasIniciosAula.id });
    case "aula.concluida":
      return tx
        .insert(metricasConclusoesAula)
        .values({
          ...chave,
          cursoId: evento.payload.cursoId,
          jornadaId: evento.payload.jornadaId,
          aulaId: evento.payload.aulaId,
          ordemAula: evento.payload.ordemAula,
          concluidaEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasConclusoesAula.id })
        .returning({ id: metricasConclusoesAula.id });
    case "curso.concluido":
      return tx
        .insert(metricasConclusoesCurso)
        .values({
          ...chave,
          cursoId: evento.payload.cursoId,
          jornadaId: evento.payload.jornadaId,
          concluidoEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasConclusoesCurso.id })
        .returning({ id: metricasConclusoesCurso.id });
    case "presenca.registrada":
      return tx
        .insert(metricasPresencas)
        .values({
          ...chave,
          eventoId: evento.payload.eventoId,
          jornadaId: evento.payload.jornadaId,
          registradaEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasPresencas.id })
        .returning({ id: metricasPresencas.id });
    case "inscricao.confirmada":
      return tx
        .insert(metricasInscricoes)
        .values({
          ...chave,
          eventoId: evento.payload.eventoId,
          jornadaId: evento.payload.jornadaId,
          confirmadaEm: evento.ocorridoEm,
        })
        .onConflictDoNothing({ target: metricasInscricoes.id })
        .returning({ id: metricasInscricoes.id });
  }
};

export const projetarEvento = (tx: TransacaoMetricas, evento: EventoDominio) =>
  Effect.gen(function* () {
    switch (evento.tipo) {
      case "matricula.criada":
      case "aula.iniciada":
      case "aula.concluida":
      case "curso.concluido":
      case "presenca.registrada":
      case "inscricao.confirmada": {
        yield* serializarDashboard(tx, evento.empresa);
        const [novo] = yield* inserirFato(tx, evento);
        if (novo !== undefined) {
          yield* apagarDashboard(tx, evento.empresa);
        }
        return;
      }
      case "tutor.respondido":
        yield* tx
          .insert(metricasRespostasTutor)
          .values({
            id: evento.id,
            empresaId: evento.empresa,
            ...evento.payload,
            respondidaEm: evento.ocorridoEm,
          })
          .onConflictDoNothing({ target: metricasRespostasTutor.id });
        return;
      default:
        return;
    }
  });
