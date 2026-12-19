import {
  registroAuditoriaIdSchema,
  type ContextoAutenticado,
  type EntradaAuditoria,
  type EventoDominio,
  type RegistroAuditoria,
} from "@mind/contrato";
import { desc } from "drizzle-orm";
import { Data, Effect } from "effect";

import {
  ServicoBanco,
  type ContextoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { registrosAuditoria } from "./schema";

export class AcessoNegado extends Data.TaggedError("AcessoNegado") {}

export const gravarAuditoria = (
  transacao: TransacaoComContexto,
  contexto: ContextoBanco,
  entrada: EntradaAuditoria,
  ocorridoEm: Date,
) =>
  transacao.consultas.insert(registrosAuditoria).values({
    ...entrada,
    id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
    empresaId: contexto.empresaId,
    usuarioId: contexto.usuarioId,
    ocorridoEm,
  });

export const auditarEvento = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "auditoria.registro_solicitado" }>,
) =>
  gravarAuditoria(
    transacao,
    { empresaId: evento.empresa, usuarioId: evento.payload.usuarioId },
    { acao: evento.payload.acao, recurso: evento.payload.recurso },
    new Date(evento.ocorridoEm),
  );

export const exigirPlataforma = (
  contexto: ContextoAutenticado,
  recurso: string,
) =>
  Effect.gen(function* () {
    if (contexto.papeis.includes("plataforma")) return;
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      gravarAuditoria(
        transacao,
        contexto,
        { acao: "acesso_negado", recurso },
        new Date(),
      ),
    );
    return yield* new AcessoNegado();
  });

export const lerAuditoria = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const recurso = "privacidade.lerAuditoria";
    yield* exigirPlataforma(contexto, recurso);
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso },
          new Date(),
        );
        const linhas = yield* transacao.consultas
          .select()
          .from(registrosAuditoria)
          .orderBy(
            desc(registrosAuditoria.ocorridoEm),
            desc(registrosAuditoria.id),
          );
        const registros: Array<RegistroAuditoria> = linhas.map((linha) => ({
          ...linha,
          ocorridoEm: linha.ocorridoEm.toISOString(),
        }));
        return { registros };
      }),
    );
  });
