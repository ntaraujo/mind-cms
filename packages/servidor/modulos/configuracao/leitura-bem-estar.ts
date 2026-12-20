import type { LerBemEstarLigado } from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerConfiguracao } from "./servico";

/** A mesma capacidade de leitura do mock: aplica as camadas sem elevar o papel do aluno. */
export const criarLeituraBemEstarLigado =
  (abrirBanco: ReturnType<typeof criarServicoBanco>): LerBemEstarLigado =>
  async ({ empresaId }) => {
    const [resolucao] = await Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(
            lerConfiguracao(
              { empresaId, usuarioId: null },
              {
                chave: "bemEstarLigado",
                contexto: { empresaId, recorte: null, alunoId: null },
              },
            ),
            ServicoBanco,
            banco,
          ),
        ),
      ),
    );
    if (resolucao === undefined)
      throw new Error(
        "Configura├º├úo de bem-estar n├úo devolveu a cadeia escalar",
      );
    const { vencedora } = resolucao;
    if (vencedora.dado.chave !== "bemEstarLigado") {
      throw new Error("Resolu├º├úo de bem-estar retornou outra chave");
    }
    return vencedora.dado;
  };
