import {
  checkinIdSchema,
  consentimentoIdSchema,
  finalidadeCheckinBemEstar,
  jornadaIdSchema,
  type CheckinRegistrado,
  type Consentimento,
  type QuestionarioBemEstar,
  type ParticipantesDemonstracao,
  type ResponderCheckin,
} from "@mind/contrato";
import type { gravarCheckinDaCarga } from "../../servidor/modulos/bem-estar/servico";
import type { gravarConsentimento } from "../../servidor/modulos/privacidade/consentimentos";

export const montarBemEstarDemonstracao = (
  referencia: Date,
  questionario: QuestionarioBemEstar,
  turmaDemonstracao: ParticipantesDemonstracao,
) => {
  const instante = (dias: number) =>
    new Date(referencia.getTime() + dias * 86_400_000).toISOString();
  return turmaDemonstracao.map(({ empresaId, membro }) => {
    const consentimento: Consentimento = {
      id: consentimentoIdSchema.parse(`consentimento-${membro.usuarioId}`),
      empresaId,
      usuarioId: membro.usuarioId,
      finalidade: finalidadeCheckinBemEstar,
      decisao: "concedido",
      registradoEm: instante(-71),
    };
    const entradaConsentimento = {
      finalidade: consentimento.finalidade,
      decisao: consentimento.decisao,
    } satisfies Parameters<typeof gravarConsentimento>[1];
    const resposta = (momento: "inicial" | "final"): ResponderCheckin => ({
      questionarioId: questionario.id,
      consentimentoId: consentimento.id,
      respostas: questionario.perguntas.map(({ id, escala }) => ({
        perguntaId: id,
        valor:
          momento === "inicial"
            ? escala.minimo + Math.floor((escala.maximo - escala.minimo) / 4)
            : escala.maximo - Math.floor((escala.maximo - escala.minimo) / 4),
      })),
    });
    return {
      empresaId,
      usuarioId: membro.usuarioId,
      consentimento,
      entradaConsentimento,
      idConsentimento: consentimento.id satisfies Parameters<
        typeof gravarConsentimento
      >[2],
      dataConsentimento: new Date(
        consentimento.registradoEm,
      ) satisfies Parameters<typeof gravarConsentimento>[3],
      checkins: [
        {
          registro: {
            id: checkinIdSchema.parse(`checkin-inicial-${membro.usuarioId}`),
            momento: "inicial",
            respondidoEm: instante(-70),
          } satisfies CheckinRegistrado &
            Parameters<typeof gravarCheckinDaCarga>[1],
          jornadaId: null satisfies Parameters<typeof gravarCheckinDaCarga>[2],
          resposta: resposta("inicial") satisfies Parameters<
            typeof gravarCheckinDaCarga
          >[3],
        },
        {
          registro: {
            id: checkinIdSchema.parse(`checkin-final-${membro.usuarioId}`),
            momento: "final",
            respondidoEm: instante(-15),
          } satisfies CheckinRegistrado &
            Parameters<typeof gravarCheckinDaCarga>[1],
          jornadaId: jornadaIdSchema.parse("jornada-flow") satisfies Parameters<
            typeof gravarCheckinDaCarga
          >[2],
          resposta: resposta("final") satisfies Parameters<
            typeof gravarCheckinDaCarga
          >[3],
        },
      ],
    };
  });
};
