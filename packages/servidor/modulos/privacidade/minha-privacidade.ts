import {
  pedidoTitularIdSchema,
  type Consentimento,
  type ContextoAutenticado,
  type FinalidadeConsentimento,
  type MinhaPrivacidade,
  type PaginaEntrada,
} from "@mind/contrato";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { gravarAuditoria } from "./auditoria";
import { pedidoParaContrato } from "./pedidos";
import { consentimentos, pedidosTitular } from "./schema";

/**
 * O que o próprio titular vê na tela de privacidade: a decisão mais recente
 * de cada finalidade. A RLS já limita à empresa.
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
          .select({
            id: consentimentos.id,
            empresaId: consentimentos.empresaId,
            usuarioId: consentimentos.usuarioId,
            finalidade: consentimentos.finalidade,
            decisao: consentimentos.decisao,
            registradoEm: consentimentos.registradoEm,
          })
          .from(consentimentos)
          .where(eq(consentimentos.usuarioId, contexto.usuarioId))
          .orderBy(desc(consentimentos.ordem));
        const ultimas = new Map<FinalidadeConsentimento, Consentimento>();
        for (const linha of decisoes) {
          if (!ultimas.has(linha.finalidade)) {
            ultimas.set(linha.finalidade, {
              id: linha.id,
              empresaId: linha.empresaId,
              usuarioId: linha.usuarioId,
              finalidade: linha.finalidade,
              decisao: linha.decisao,
              registradoEm: linha.registradoEm.toISOString(),
            });
          }
        }
        const saida: MinhaPrivacidade = {
          consentimentos: [...ultimas.values()],
        };
        return saida;
      }),
    );
  });

/**
 * Uma página dos pedidos que o próprio titular abriu, do mais novo para o
 * mais antigo. Pede um a mais que o limite para saber se há outra página.
 */
export const lerMeusPedidos = (
  contexto: ContextoAutenticado,
  { limite, cursor }: PaginaEntrada,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso: "privacidade.meusPedidos" },
          new Date(),
          "rota_privacidade",
        );
        const linhas = yield* transacao.consultas
          .select()
          .from(pedidosTitular)
          .where(
            and(
              eq(pedidosTitular.usuarioId, contexto.usuarioId),
              cursor === null
                ? undefined
                : or(
                    lt(pedidosTitular.criadoEm, new Date(cursor.instante)),
                    and(
                      eq(pedidosTitular.criadoEm, new Date(cursor.instante)),
                      lt(
                        pedidosTitular.id,
                        pedidoTitularIdSchema.parse(cursor.id),
                      ),
                    ),
                  ),
            ),
          )
          .orderBy(desc(pedidosTitular.criadoEm), desc(pedidosTitular.id))
          .limit(limite + 1);
        const pagina = linhas.slice(0, limite);
        const ultima = pagina.at(-1);
        return {
          itens: pagina.map(pedidoParaContrato),
          proximoCursor:
            linhas.length > limite && ultima !== undefined
              ? { instante: ultima.criadoEm.toISOString(), id: ultima.id }
              : null,
        };
      }),
    );
  });
