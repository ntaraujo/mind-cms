import {
  aplicarMascaramento,
  type ContextoAutenticado,
  type MascararTextoEntrada,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { contagensMascaramento } from "./schema";

export const mascararTexto = (
  contexto: ContextoAutenticado,
  entrada: MascararTextoEntrada,
) =>
  Effect.gen(function* () {
    const { saida, contagens } = aplicarMascaramento(entrada.texto);
    if (contagens.size === 0) return saida;

    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      transacao.consultas
        .insert(contagensMascaramento)
        .values(
          Array.from(contagens, ([categoria, quantidade]) => ({
            empresaId: contexto.empresaId,
            categoria,
            quantidade,
          })),
        )
        .onConflictDoUpdate({
          target: [
            contagensMascaramento.empresaId,
            contagensMascaramento.categoria,
          ],
          set: {
            quantidade: sql`${contagensMascaramento.quantidade} + excluded.quantidade`,
          },
        }),
    );
    return saida;
  });
