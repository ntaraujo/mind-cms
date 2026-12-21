import { codigoQrSchema, type EmpresaId } from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  eventosAoVivo,
  ingressosAoVivo,
  inscricoesAoVivo,
  presencasAoVivo,
  sessoesAoVivo,
} from "../../servidor/modulos/eventos-ao-vivo/schema";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";
import type { montarHistoriaDemonstracao } from "./historia";

export class LinkSessaoDemonstracaoAusente extends Data.TaggedError(
  "LinkSessaoDemonstracaoAusente",
)<{ readonly sessaoId: string }> {}

export const carregarAgendaDemonstracao = (
  transacao: TransacaoComContexto,
  empresaId: EmpresaId,
  agenda: Awaited<ReturnType<typeof montarHistoriaDemonstracao>>["agenda"],
) =>
  Effect.gen(function* () {
    for (const evento of agenda.eventos)
      yield* transacao.consultas.insert(eventosAoVivo).values({
        ...evento,
        empresaId,
        inicio: new Date(evento.inicio),
      });

    for (const sessao of agenda.sessoes) {
      const meio = agenda.links.find((item) => item.sessaoId === sessao.id);
      if (sessao.modalidade !== "presencial" && meio === undefined)
        return yield* new LinkSessaoDemonstracaoAusente({
          sessaoId: sessao.id,
        });
      yield* transacao.consultas.insert(sessoesAoVivo).values({
        ...sessao,
        empresaId,
        inicio: new Date(sessao.inicio),
        fim: new Date(sessao.fim),
        link: meio === undefined ? null : meio.link,
      });
    }

    for (const inscricao of agenda.inscricoes) {
      const credenciadoEm = agenda.presencas.reduce<Date | null>(
        (primeiro, item) => {
          const sessao = agenda.sessoes.find(
            (sessao) => sessao.id === item.presenca.sessaoId,
          );
          if (
            item.empresaId !== inscricao.empresaId ||
            item.usuarioId !== inscricao.usuarioId ||
            item.presenca.origem !== "qr_sala" ||
            sessao?.eventoId !== inscricao.eventoId ||
            sessao.modalidade === "online"
          )
            return primeiro;
          const instante = new Date(item.presenca.registradaEm);
          return primeiro === null || instante < primeiro ? instante : primeiro;
        },
        null,
      );
      yield* transacao.consultas.insert(inscricoesAoVivo).values({
        ...inscricao,
        confirmadoEm: new Date(inscricao.confirmadoEm),
      });
      yield* transacao.consultas.insert(ingressosAoVivo).values({
        empresaId: inscricao.empresaId,
        eventoId: inscricao.eventoId,
        usuarioId: inscricao.usuarioId,
        codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
        credenciadoEm,
      });
    }

    for (const { empresaId, usuarioId, presenca } of agenda.presencas)
      yield* transacao.consultas.insert(presencasAoVivo).values({
        empresaId,
        usuarioId,
        ...presenca,
        registradaEm: new Date(presenca.registradaEm),
      });
  });
