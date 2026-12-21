import {
  aulaIdSchema,
  blocoIdSchema,
  versaoConteudoIdSchema,
  type AgendaDemonstracao,
  type GravacaoDemonstracao,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";

/** Aula de gravação de cada sessão demonstrativa gravada que a agenda tem. */
export const montarAulasGravacaoDemonstracao = (
  agenda: AgendaDemonstracao,
  gravacao: GravacaoDemonstracao,
) =>
  agenda.sessoes
    .filter((sessao) => sessao.id === "sessao-decidir-incompleto")
    .map((sessao) => {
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
    });
