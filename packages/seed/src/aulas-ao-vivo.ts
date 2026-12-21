import {
  blocoIdSchema,
  versaoConteudoIdSchema,
  type AulaPersistida,
  type AgendaDemonstracao,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";

export const montarAulasAoVivo = (
  agenda: AgendaDemonstracao,
): PublicacaoAtualAulaParaIndice[] =>
  agenda.sessoes.flatMap((sessao) =>
    agenda.eventos
      .filter((evento) => evento.id === sessao.eventoId)
      .map((evento) => {
        const duracaoMinutos =
          (Date.parse(sessao.fim) - Date.parse(sessao.inicio)) / 60_000;
        const aula = {
          id: sessao.aulaId,
          tipo: "ao_vivo",
          titulo: sessao.titulo,
          duracaoMinutos,
          encontro: {
            id: sessao.eventoId,
            jornadaId: sessao.jornadaId,
            titulo: sessao.titulo,
            inicio: sessao.inicio,
            duracaoMinutos,
            modalidade: sessao.modalidade,
            local: evento.local,
          },
          blocos: [
            {
              id: blocoIdSchema.parse(`${sessao.aulaId}-bloco-1`),
              tipo: "texto",
              conteudo: [
                {
                  tipo: "paragrafo",
                  trechos: [
                    { texto: sessao.titulo, negrito: false, italico: false },
                  ],
                },
              ],
            },
          ],
        } satisfies AulaPersistida;
        const versaoId = versaoConteudoIdSchema.parse(
          `semente-${sessao.aulaId}`,
        );
        return {
          aula,
          cursoId: sessao.cursoId,
          jornadaId: sessao.jornadaId,
          versaoId,
        };
      }),
  );
