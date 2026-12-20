import {
  registroAuditoriaIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type OrigemAuditoria,
  type RegistroAuditoria,
  type UsuarioId,
} from "@mind/contrato";
import { desc } from "drizzle-orm";
import { Data, Effect } from "effect";

import {
  ServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { vincularAtorAuditoria } from "./exclusao";
import { registrosAuditoria } from "./schema";

export class AcessoNegado extends Data.TaggedError("AcessoNegado") {}

export const gravarAuditoria = (
  transacao: TransacaoComContexto,
  contexto: {
    readonly empresaId: EmpresaId;
    readonly usuarioId: UsuarioId | null;
  },
  entrada: Pick<RegistroAuditoria, "acao" | "recurso">,
  ocorridoEm: Date,
  origem: OrigemAuditoria,
) =>
  Effect.gen(function* () {
    const usuarioId =
      contexto.usuarioId === null
        ? null
        : yield* vincularAtorAuditoria(
            transacao,
            { empresaId: contexto.empresaId, usuarioId: contexto.usuarioId },
            ocorridoEm,
          );
    yield* transacao.consultas.insert(registrosAuditoria).values({
      ...entrada,
      id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
      empresaId: contexto.empresaId,
      usuarioId,
      origem,
      ocorridoEm,
    });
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
    evento.payload.usuarioId === null ? "evento_chave_api" : "evento_dominio",
  );

export const exigirPlataforma = (
  contexto: ContextoAutenticado,
  recurso: string,
  origem: OrigemAuditoria = "rota_privacidade",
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
        origem,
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
          "rota_privacidade",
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
