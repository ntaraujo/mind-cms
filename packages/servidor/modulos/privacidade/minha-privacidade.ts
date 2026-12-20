import type {
  Consentimento,
  ContextoAutenticado,
  MinhaPrivacidade,
} from "@mind/contrato";
import { asc, desc, eq } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { paraContrato } from "./pedidos";
import { consentimentos, pedidosTitular } from "./schema";

/**
 * O que o próprio titular vê na tela de privacidade: a decisão mais recente
 * de cada finalidade e os pedidos que abriu. A RLS já limita à empresa.
 */
export const lerMinhaPrivacidade = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const decisoes = yield* transacao.consultas
          .select()
          .from(consentimentos)
          .where(eq(consentimentos.usuarioId, contexto.usuarioId))
          .orderBy(asc(consentimentos.registradoEm), asc(consentimentos.id));
        const ultimas = new Map<string, Consentimento>();
        for (const linha of decisoes) {
          ultimas.set(linha.finalidade, {
            ...linha,
            registradoEm: linha.registradoEm.toISOString(),
          });
        }
        const pedidos = yield* transacao.consultas
          .select()
          .from(pedidosTitular)
          .where(eq(pedidosTitular.usuarioId, contexto.usuarioId))
          .orderBy(desc(pedidosTitular.criadoEm), desc(pedidosTitular.id));
        const saida: MinhaPrivacidade = {
          consentimentos: [...ultimas.values()],
          pedidos: pedidos.map(paraContrato),
        };
        return saida;
      }),
    );
  });
