import type { CursorPagina, PaginaEntrada } from "@mind/contrato";

/** Do mais novo para o mais antigo; o id desempata o mesmo instante. */
const vemAntes = (a: CursorPagina, b: CursorPagina) =>
  a.instante !== b.instante
    ? Date.parse(a.instante) > Date.parse(b.instante)
    : a.id > b.id;

/**
 * Pagina em memória como o servidor pagina no banco: ordena pela chave,
 * continua depois do cursor e devolve o cursor do último item quando há mais.
 */
export const paginar = <T, Cursor extends CursorPagina>(
  itens: Iterable<T>,
  chave: (item: T) => Cursor,
  { limite, cursor }: PaginaEntrada,
) => {
  const ordenados = [...itens].sort((a, b) =>
    vemAntes(chave(a), chave(b)) ? -1 : vemAntes(chave(b), chave(a)) ? 1 : 0,
  );
  const restantes =
    cursor === null
      ? ordenados
      : ordenados.filter((item) => vemAntes(cursor, chave(item)));
  const pagina = restantes.slice(0, limite);
  const ultimo = pagina.at(-1);
  return {
    itens: pagina,
    proximoCursor:
      restantes.length > limite && ultimo !== undefined ? chave(ultimo) : null,
  };
};
