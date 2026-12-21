import type { LerBemEstarLigado } from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerConfiguracao } from "./servico";

export const criarLeitorBemEstarLigado =
  (abrirBanco: ReturnType<typeof criarServicoBanco>): LerBemEstarLigado =>
  async ({ empresaId }) => {
    const [resultado] = await Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(
            lerConfiguracao(
              { empresaId, usuarioId: null },
              {
                chave: "bemEstarLigado",
                contexto: { empresaId, alunoId: null, recorte: null },
              },
            ),
            ServicoBanco,
            banco,
          ),
        ),
      ),
    );
    if (
      resultado === undefined ||
      resultado.vencedora.dado.chave !== "bemEstarLigado"
    ) {
      throw new Error(
        "Resolução da configuração de bem-estar sem valor tipado",
      );
    }
    return resultado.vencedora.dado;
  };
