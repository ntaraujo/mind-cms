import { z } from "zod";

/** O maior número de itens que uma página pode pedir. */
export const LIMITE_PAGINA_MAXIMO = 50;

/**
 * Onde a página anterior parou: o instante e o id do último item. As listas
 * paginadas vêm do mais novo para o mais antigo, e o id desempata itens do
 * mesmo instante, então a próxima página começa logo depois deste par.
 */
export const cursorPaginaSchema = z.strictObject({
  instante: z.iso.datetime(),
  id: z.string().min(1),
});
export type CursorPagina = z.infer<typeof cursorPaginaSchema>;

/** O pedido de uma página: quantos itens e de onde continuar (`null` é o começo). */
export const paginaEntradaSchema = z.strictObject({
  limite: z.int().min(1).max(LIMITE_PAGINA_MAXIMO),
  cursor: cursorPaginaSchema.nullable(),
});
export type PaginaEntrada = z.infer<typeof paginaEntradaSchema>;

/** Uma página de itens; `proximoCursor` é `null` quando não há mais. */
export const paginaSchema = <T extends z.ZodType>(item: T) =>
  z.strictObject({
    itens: z.array(item).readonly(),
    proximoCursor: cursorPaginaSchema.nullable(),
  });
