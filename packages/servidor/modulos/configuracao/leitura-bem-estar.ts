import type { LerBemEstarLigado } from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerConfiguracao } from "./servico";

/** A mesma capacidade de leitura do mock: aplica as camadas sem elevar o papel do aluno. */
export const criarLeituraBemEstarLigado =
  (abrirBanco: ReturnType<typeof criarServicoBanco>): LerBemEstarLigado =>
  async ({ empresaId }) => {
    const { vencedora } = await Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(
            lerConfiguracao(
              { empresaId, usuarioId: null },
              "bemEstarLigado",
              null,
              null,
            ),
            ServicoBanco,
            banco,
          ),
        ),
      ),
    );
    if (vencedora.dado.chave !== "bemEstarLigado") {
      throw new Error("Resolução de bem-estar retornou outra chave");
    }
    return vencedora.dado;
  };
