import {
  ContextoTitularNecessario,
  consentimentoIdSchema,
  finalidadeConsentimentoSchema,
  type Consentimento,
  type ConsentimentoId,
  type ContextoAutenticado,
  type RegistrarConsentimentoEntrada,
} from "@mind/contrato";
import { and, desc, eq } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import type { TransacaoComContexto } from "../../src/banco/servico";
import { exigirTitularNaoRemovido } from "./exclusao";
import { consentimentos } from "./schema";

const titularDaTransacao = (transacao: TransacaoComContexto) =>
  Effect.gen(function* () {
    const contexto = transacao.contexto;
    if ("escopo" in contexto || contexto.usuarioId === null) {
      return yield* Effect.fail(new ContextoTitularNecessario());
    }
    return { empresaId: contexto.empresaId, usuarioId: contexto.usuarioId };
  });

export const gravarConsentimento = (
  transacao: TransacaoComContexto,
  entrada: RegistrarConsentimentoEntrada,
  id: ConsentimentoId,
  registradoEm: Date,
) =>
  Effect.gen(function* () {
    const contexto = yield* titularDaTransacao(transacao);
    yield* exigirTitularNaoRemovido(transacao, contexto);
    const [anterior] = yield* transacao.consultas
      .select({ ordem: consentimentos.ordem })
      .from(consentimentos)
      .where(
        and(
          eq(consentimentos.empresaId, contexto.empresaId),
          eq(consentimentos.usuarioId, contexto.usuarioId),
          eq(consentimentos.finalidade, entrada.finalidade),
        ),
      )
      .orderBy(desc(consentimentos.ordem))
      .limit(1);
    yield* transacao.consultas.insert(consentimentos).values({
      ...entrada,
      ...contexto,
      id,
      registradoEm,
      ordem: anterior === undefined ? 1 : anterior.ordem + 1,
    });
  });

export const verificarConsentimentoCheckin = (
  transacao: TransacaoComContexto,
  consentimentoId: ConsentimentoId,
) =>
  Effect.gen(function* () {
    const contexto = yield* titularDaTransacao(transacao);
    const ativo = yield* exigirTitularNaoRemovido(transacao, contexto).pipe(
      Effect.as(true),
      Effect.catchTag("TitularRemovido", () => Effect.succeed(false)),
    );
    if (!ativo) return false;
    const [decisao] = yield* transacao.consultas
      .select({ id: consentimentos.id, decisao: consentimentos.decisao })
      .from(consentimentos)
      .where(
        and(
          eq(consentimentos.empresaId, contexto.empresaId),
          eq(consentimentos.usuarioId, contexto.usuarioId),
          eq(
            consentimentos.finalidade,
            finalidadeConsentimentoSchema.parse("checkin_bem_estar"),
          ),
        ),
      )
      .orderBy(desc(consentimentos.ordem))
      .limit(1);
    return (
      decisao !== undefined &&
      decisao.id === consentimentoId &&
      decisao.decisao === "concedido"
    );
  });

export const registrarConsentimento = (
  contexto: ContextoAutenticado,
  entrada: RegistrarConsentimentoEntrada,
) =>
  Effect.gen(function* () {
    const registro = {
      ...entrada,
      id: consentimentoIdSchema.parse(crypto.randomUUID()),
      usuarioId: contexto.usuarioId,
      empresaId: contexto.empresaId,
      registradoEm: new Date(),
    };
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* gravarConsentimento(
          transacao,
          entrada,
          registro.id,
          registro.registradoEm,
        );
      }),
    );
    return {
      id: registro.id,
      empresaId: registro.empresaId,
      usuarioId: registro.usuarioId,
      finalidade: registro.finalidade,
      decisao: registro.decisao,
      registradoEm: registro.registradoEm.toISOString(),
    } satisfies Consentimento;
  });
