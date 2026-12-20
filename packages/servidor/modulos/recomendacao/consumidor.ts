import type { EmpresaId, EventoDominio, UsuarioId } from "@mind/contrato";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { gravarSinal } from "./repositorio";
import { recomendacoesCalculadas } from "./schema";

const invalidar = (
  tx: TransacaoComContexto,
  empresaId: EmpresaId,
  usuarioId: UsuarioId | null,
  ocorridoEm: string,
) =>
  tx.consultas
    .update(recomendacoesCalculadas)
    .set({ invalidadaEm: ocorridoEm })
    .where(
      and(
        eq(recomendacoesCalculadas.empresaId, empresaId),
        usuarioId === null
          ? undefined
          : eq(recomendacoesCalculadas.usuarioId, usuarioId),
        lt(recomendacoesCalculadas.calculadaEm, ocorridoEm),
        or(
          isNull(recomendacoesCalculadas.invalidadaEm),
          lt(recomendacoesCalculadas.invalidadaEm, ocorridoEm),
        ),
      ),
    )
    .pipe(Effect.asVoid);

/** O consumidor comum verifica e grava o recibo junto com estas mudanças. */
export const consumirEventoRecomendacao = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
) => {
  switch (evento.tipo) {
    case "sinal.recebido":
      if (evento.payload.sinal.tipo === "checkin-concluido")
        return gravarSinal(tx, evento);
      return gravarSinal(tx, evento).pipe(
        Effect.andThen(
          invalidar(
            tx,
            evento.empresa,
            evento.payload.usuarioId,
            evento.ocorridoEm,
          ),
        ),
      );
    case "matricula.criada":
    case "aula.concluida":
    case "trilha.concluida":
      return invalidar(
        tx,
        evento.empresa,
        evento.payload.usuarioId,
        evento.ocorridoEm,
      );
    case "evento.agendado":
      return invalidar(tx, evento.empresa, null, evento.ocorridoEm);
    case "configuracao.alterada": {
      // Um evento global não assume empresa. A próxima leitura consulta a
      // Configuração atual, incluindo a camada global, na empresa do aluno.
      if (evento.empresa === null) return Effect.void;
      const { alvo } = evento.payload;
      return invalidar(
        tx,
        evento.empresa,
        alvo.camada === "aluno" ? alvo.alunoId : null,
        evento.ocorridoEm,
      );
    }
    default:
      return Effect.void;
  }
};
