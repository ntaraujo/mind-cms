import {
  encontrosDosCursos,
  eventoEncerrado,
  type ClienteContrato,
  type CursoId,
  type CursoResumo,
  type EventoAoVivoResumo,
  type JornadaComCursos,
} from "@mind/contrato";

import { comPrazo } from "@/lib/prazo";

/**
 * Conteúdo não responde o encontro de um curso (decisão do #34): a tela lê
 * a agenda de Eventos ao vivo e o detalhe de cada evento ainda aberto, e
 * projeta o primeiro encontro ativo com sessão ligada ao curso. É o mesmo
 * cálculo, com as mesmas rotas públicas, que Conteúdo fazia antes.
 */
export type EncontrosDosCursos = ReadonlyMap<CursoId, EventoAoVivoResumo>;

/**
 * Prazo técnico de espera do navegador pela composição inteira (agenda e
 * detalhes), como no painel da plataforma (#57). Ao vencer, as requisições
 * são canceladas pelo sinal, nada é repetido e o loader falha com a mensagem,
 * que a tela de erro da rota mostra.
 */
const prazoEncontrosMs = 2 * 60_000;

export const lerEncontrosDosCursos = (
  cliente: ClienteContrato,
): Promise<EncontrosDosCursos> =>
  comPrazo(
    prazoEncontrosMs,
    "O navegador não recebeu resposta da agenda de encontros em 2 minutos e parou de esperar.",
    async (signal) => {
      const agora = Date.now();
      const agenda = await cliente.eventosAoVivo.agenda({}, { signal });
      const abertos = await Promise.all(
        agenda
          .filter((evento) => !eventoEncerrado(evento, agora))
          .map(({ id }) =>
            cliente.eventosAoVivo.detalhe({ eventoId: id }, { signal }),
          ),
      );
      return encontrosDosCursos(abertos, agora);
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
