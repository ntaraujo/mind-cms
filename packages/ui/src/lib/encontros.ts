import {
  encontrosDosCursos,
  type ClienteContrato,
  type CursoId,
  type CursoResumo,
  type EventoAoVivoResumo,
  type JornadaComCursos,
} from "@mind/contrato";

import { comPrazo } from "@/lib/prazo";

/**
 * Conteúdo não responde o encontro de um curso (decisão do #34): a tela lê
 * a agenda detalhada de Eventos ao vivo, que traz cada evento ainda aberto
 * com as sessões que o detalhe mostraria, e projeta o primeiro encontro ativo
 * com sessão ligada ao curso. É o mesmo cálculo que Conteúdo fazia antes,
 * num pedido só.
 */
export type EncontrosDosCursos = ReadonlyMap<CursoId, EventoAoVivoResumo>;

/**
 * Prazo técnico de espera do navegador pela agenda detalhada, como no painel
 * da plataforma (#57). Ao vencer, a requisição é cancelada pelo sinal, nada é
 * repetido e o loader falha com a mensagem, que a tela de erro da rota mostra.
 */
const prazoEncontrosMs = 2 * 60_000;

export const lerEncontrosDosCursos = (
  cliente: ClienteContrato,
): Promise<EncontrosDosCursos> =>
  comPrazo(
    prazoEncontrosMs,
    "O navegador não recebeu resposta da agenda de encontros em 2 minutos e parou de esperar.",
    async (signal) => {
      const agenda = await cliente.eventosAoVivo.agendaDetalhada(
        {},
        { signal },
      );
      return encontrosDosCursos(agenda, Date.now());
    },
  );

/** O curso com o encontro composto da agenda, ou sem encontro. */
export const comEncontro = <C extends CursoResumo>(
  curso: C,
  encontros: EncontrosDosCursos,
): C => {
  const encontro = encontros.get(curso.id);
  return { ...curso, encontro: encontro === undefined ? null : encontro };
};

export const jornadaComEncontros = (
  item: JornadaComCursos,
  encontros: EncontrosDosCursos,
): JornadaComCursos => ({
  ...item,
  cursos: item.cursos.map((curso) => comEncontro(curso, encontros)),
});
