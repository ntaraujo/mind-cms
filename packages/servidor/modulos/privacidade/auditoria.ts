import {
  registroAuditoriaIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type FalhaNegacaoAuditada,
  type RegistroAuditoriaPlataforma,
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

export const auditarRecusaTitularRemovido = (
  contexto: ContextoAutenticado,
  recurso:
    "privacidade.registrarConsentimento" | "privacidade.criarPedidoTitular",
  negacao: FalhaNegacaoAuditada["negacao"],
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const ator = { empresaId: contexto.empresaId, usuarioId: null };
    yield* banco.executar(ator, (tx) =>
      gravarAuditoria(
        tx,
        ator,
        { acao: "acesso_negado", recurso },
        new Date(),
        "rota_privacidade",
      ),
    );
  }).pipe(
    Effect.mapError(
      (erro) =>
        new AggregateError([negacao, erro], "Falha ao auditar acesso negado"),
    ),
    Effect.andThen(Effect.fail(negacao)),
  );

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
    const negacao = new AcessoNegado();
    yield* banco
      .executar(contexto, (transacao) =>
        gravarAuditoria(
          transacao,
          contexto,
          { acao: "acesso_negado", recurso },
          new Date(),
          origem,
        ),
      )
      .pipe(
        Effect.mapError(
          (erro) =>
            new AggregateError(
              [negacao, erro],
              "Falha ao auditar acesso negado",
            ),
        ),
      );
    return yield* negacao;
  });

export class EscopoAuditoriaNaoEncontrado extends Data.TaggedError(
  "EscopoAuditoriaNaoEncontrado",
) {}

export type ConsultarEmpresaParaAuditoria = (
  empresaId: EmpresaId,
) => Effect.Effect<boolean, Error>;

export const lerAuditoria = (
  contexto: ContextoAutenticado,
  empresaId: EmpresaId,
  empresaExiste: ConsultarEmpresaParaAuditoria,
) =>
  Effect.gen(function* () {
    const recurso = "privacidade.lerAuditoria";
    yield* exigirPlataforma(contexto, recurso);
    const existe = yield* empresaExiste(empresaId).pipe(
      Effect.timeout("10 seconds"),
    );
    const banco = yield* ServicoBanco;
    if (!existe) {
      const negacao = new EscopoAuditoriaNaoEncontrado();
      yield* banco
        .executar(contexto, (tx) =>
          gravarAuditoria(
            tx,
            contexto,
            { acao: "acesso_negado", recurso },
            new Date(),
            "rota_privacidade",
          ),
        )
        .pipe(
          Effect.mapError(
            (erro) =>
              new AggregateError(
                [negacao, erro],
                "Falha ao auditar acesso negado",
              ),
          ),
        );
      return yield* negacao;
    }
    const escopo = { empresaId, usuarioId: contexto.usuarioId };
    return yield* banco.executar(escopo, (transacao) =>
      Effect.gen(function* () {
        yield* gravarAuditoria(
          transacao,
          escopo,
          { acao: "leitura_sensivel", recurso },
          new Date(),
          "rota_privacidade",
        );
        const linhas = yield* transacao.consultas
          .select({
            id: registrosAuditoria.id,
            empresaId: registrosAuditoria.empresaId,
            acao: registrosAuditoria.acao,
            recurso: registrosAuditoria.recurso,
            origem: registrosAuditoria.origem,
            servico: registrosAuditoria.servico,
            fatoId: registrosAuditoria.fatoId,
            ocorridoEm: registrosAuditoria.ocorridoEm,
          })
          .from(registrosAuditoria)
          .orderBy(
            desc(registrosAuditoria.ocorridoEm),
            desc(registrosAuditoria.id),
          );
        const registros: readonly RegistroAuditoriaPlataforma[] = linhas.map(
          (linha) => ({
            ...linha,
            ocorridoEm: linha.ocorridoEm.toISOString(),
          }),
        );
        return { registros };
      }),
    );
  });
