import {
  blocoIdSchema,
  versaoConteudoIdSchema,
  type AulaPersistida,
  type AgendaDemonstracao,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";

export const montarAulasAoVivo = (agenda: AgendaDemonstracao) => {
  const publicacoes: PublicacaoAtualAulaParaIndice[] = [];
  for (const sessao of agenda.sessoes) {
    const evento = agenda.eventos.find((item) => item.id === sessao.eventoId);
    if (evento === undefined)
      throw new Error(`Evento ausente para a sessão ${sessao.id}`);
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
    const versaoId = versaoConteudoIdSchema.parse(`semente-${sessao.aulaId}`);
    publicacoes.push({
      aula,
      cursoId: sessao.cursoId,
      jornadaId: sessao.jornadaId,
      versaoId,
    });
  }
  return publicacoes;
};
