import type {
  Consentimento,
  ContextoAutenticado,
  FinalidadeConsentimento,
  MinhaPrivacidade,
} from "@mind/contrato";
import { desc, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { gravarAuditoria } from "./auditoria";
import { pedidoParaContrato } from "./pedidos";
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
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso: "privacidade.minhaPrivacidade" },
          new Date(),
          "rota_privacidade",
        );
        const decisoes = yield* transacao.consultas
          .select()
          .from(consentimentos)
          .where(eq(consentimentos.usuarioId, contexto.usuarioId))
          .orderBy(
            desc(consentimentos.registradoEm),
            // Sem ordem persistida para o mesmo instante, revogar prevalece.
            desc(sql`${consentimentos.decisao} = 'revogado'`),
            desc(consentimentos.id),
          );
        const ultimas = new Map<FinalidadeConsentimento, Consentimento>();
        for (const linha of decisoes) {
          if (ultimas.has(linha.finalidade)) continue;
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
          pedidos: pedidos.map(pedidoParaContrato),
        };
        return saida;
      }),
    );
  });
