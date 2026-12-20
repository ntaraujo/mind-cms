import {
  encontrosDosCursos,
  eventoEncerrado,
  type ClienteContrato,
  type CursoId,
  type CursoResumo,
  type EventoAoVivoResumo,
  type JornadaComCursos,
} from "@mind/contrato";

/**
 * Conteúdo não responde o encontro de um curso (decisão do #34): a tela lê
 * a agenda de Eventos ao vivo e o detalhe de cada evento ainda aberto, e
 * projeta o primeiro encontro ativo com sessão ligada ao curso. É o mesmo
 * cálculo, com as mesmas rotas públicas, que Conteúdo fazia antes.
 */
export type EncontrosDosCursos = ReadonlyMap<CursoId, EventoAoVivoResumo>;

export const lerEncontrosDosCursos = async (
  cliente: ClienteContrato,
): Promise<EncontrosDosCursos> => {
  const agora = Date.now();
  const agenda = await cliente.eventosAoVivo.agenda({});
  const abertos = await Promise.all(
    agenda
      .filter((evento) => !eventoEncerrado(evento, agora))
      .map(({ id }) => cliente.eventosAoVivo.detalhe({ eventoId: id })),
  );
  return encontrosDosCursos(abertos, agora);
};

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
