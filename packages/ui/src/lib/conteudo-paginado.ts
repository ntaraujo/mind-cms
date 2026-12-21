import type {
  ClienteContrato,
  CursoEditor,
  CursoId,
  Jornada,
  JornadaId,
} from "@mind/contrato";

import { executar, type Resultado } from "@/lib/chamada";

/** O tamanho de página que as telas pedem; o contrato aceita até 50. */
export const LIMITE_CURSOS_TELA = 12;
const LIMITE_LEITURA_COMPLETA = 50;

/**
 * Lê uma lista paginada até a última página. Serve às telas que precisam do
 * catálogo inteiro do editor (pacote da empresa, sessão de evento, editor do
 * curso); cada página é uma leitura só, sem repetir nem esperar mudança.
 */
const lerTodasAsPaginas = async <I extends string, T>(
  pagina: (cursor: { readonly id: I } | null) => Promise<
    Resultado<{
      readonly itens: readonly T[];
      readonly proximoCursor: { readonly id: I } | null;
    }>
  >,
): Promise<Resultado<readonly T[]>> => {
  const todos: T[] = [];
  let cursor: { readonly id: I } | null = null;
  for (;;) {
    const lida = await pagina(cursor);
    if (!lida.ok) return lida;
    todos.push(...lida.valor.itens);
    if (lida.valor.proximoCursor === null) return { ok: true, valor: todos };
    cursor = lida.valor.proximoCursor;
  }
};

export const lerTodasAsJornadas = (cliente: ClienteContrato) =>
  lerTodasAsPaginas<JornadaId, Jornada>((cursor) =>
    executar((signal) =>
      cliente.conteudoGestao.listarJornadas(
        { limite: LIMITE_LEITURA_COMPLETA, cursor },
        { signal },
      ),
    ),
  );

export const lerTodosOsCursos = async (
  cliente: ClienteContrato,
  jornadaId: JornadaId | null = null,
): Promise<Resultado<readonly CursoEditor[]>> => {
  const lidos = await lerTodasAsPaginas<CursoId, CursoEditor>((cursor) =>
    executar((signal) =>
      cliente.conteudoGestao.listarCursos(
        { limite: LIMITE_LEITURA_COMPLETA, cursor, jornadaId },
        { signal },
      ),
    ),
  );
  if (!lidos.ok) return lidos;
  // As páginas vêm na ordem do id; quem lê a lista espera a do título.
  return {
    ok: true,
    valor: lidos.valor.toSorted((a, b) =>
      a.rascunho.titulo.localeCompare(b.rascunho.titulo, "pt-BR"),
    ),
  };
};

/** Uma página de cursos de uma jornada, para a lista da tela. */
export const lerPaginaDeCursos = (
  cliente: ClienteContrato,
  jornadaId: JornadaId,
  cursor: { readonly id: CursoId } | null,
) =>
  executar((signal) =>
    cliente.conteudoGestao.listarCursos(
      { limite: LIMITE_CURSOS_TELA, cursor, jornadaId },
      { signal },
    ),
  );
