import {
  aulaIdSchema,
  blocoIdSchema,
  versaoConteudoIdSchema,
  type AgendaDemonstracao,
  type GravacaoDemonstracao,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";

export const montarAulaGravacaoDemonstracao = (
  agenda: AgendaDemonstracao,
  gravacao: GravacaoDemonstracao,
) => {
  const sessao = agenda.sessoes.find(
    (item) => item.id === "sessao-decidir-incompleto",
  );
  if (sessao === undefined)
    throw new Error("Sessão da gravação demonstrativa ausente");
  const aulaId = aulaIdSchema.parse(`${sessao.aulaId}-gravacao`);
  return {
    cursoId: sessao.cursoId,
    jornadaId: sessao.jornadaId,
    versaoId: versaoConteudoIdSchema.parse(`semente-${aulaId}`),
    aula: {
      id: aulaId,
      titulo: `Gravação: ${sessao.titulo}`,
      tipo: "video",
      duracaoMinutos: Math.ceil(gravacao.duracaoSegundos / 60),
      blocos: [
        {
          id: blocoIdSchema.parse(`${aulaId}-bloco-1`),
          tipo: "video",
          ...gravacao,
        },
      ],
    },
  } satisfies PublicacaoAtualAulaParaIndice;
};
