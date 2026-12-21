import {
  preferenciasNotificacaoPadrao,
  usuarioIdSchema,
  type EmpresaId,
  type EntregaPushInterna,
  type EventoDominio,
  type InscricaoPush,
  type Notificacao,
  type UsuarioId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Cause, Clock, Data, Effect, Exit } from "effect";
import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { campos, doDono, montar } from "./repositorio";
import {
  aparelhosNotificacao,
  notificacoesEnviadas,
  preferenciasNotificacao,
} from "./schema";

type ResultadoEnvioWebPush =
  { readonly estado: "entregue" } | { readonly estado: "inscricao_expirada" };

export interface EnvioWebPush {
  readonly enviar: (
    inscricao: InscricaoPush,
    notificacao: Notificacao,
  ) => Effect.Effect<ResultadoEnvioWebPush, Error>;
}

export class PlanejamentoPushInexistente extends Data.TaggedError(
  "PlanejamentoPushInexistente",
)<{ readonly notificacaoId: EntregaPushInterna["notificacaoId"] }> {}

export class ConfirmacaoPushIncompativel extends Data.TaggedError(
  "ConfirmacaoPushIncompativel",
)<{
  readonly notificacaoId: EntregaPushInterna["notificacaoId"];
  readonly aparelhoId: EntregaPushInterna["aparelhoId"];
  readonly estado:
    "nao_planejado" | "cancelado" | "pendente" | "entregue" | "falhou";
}> {}

export class TentativaPushIndisponivel extends Data.TaggedError(
  "TentativaPushIndisponivel",
)<{
  readonly notificacaoId: EntregaPushInterna["notificacaoId"];
  readonly aparelhoId: EntregaPushInterna["aparelhoId"];
  readonly estado: "iniciada" | "falhou";
}> {}

const vigente = (inscricao: InscricaoPush, agora: number) =>
  inscricao.expirationTime === null || inscricao.expirationTime > agora;

const preferenciasDoTitular = (
  { consultas }: TransacaoComContexto,
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
) =>
  consultas
    .select({ valor: preferenciasNotificacao.preferencias })
    .from(preferenciasNotificacao)
    .where(
      and(
        eq(preferenciasNotificacao.empresaId, empresaId),
        eq(preferenciasNotificacao.usuarioId, usuarioId),
      ),
    )
    .pipe(
      Effect.map(([preferencia]) =>
        preferencia === undefined
          ? preferenciasNotificacaoPadrao
          : preferencia.valor,
      ),
    );

export const planejarEntregasPush = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "notificacao.enviada" }>,
) =>
  Effect.gen(function* () {
    const { usuarioId, notificacaoId } = evento.payload;
    const [linha] = yield* transacao.consultas
      .select({ planejamentoPush: notificacoesEnviadas.planejamentoPush })
      .from(notificacoesEnviadas)
      .where(
        and(
          doDono({ empresaId: evento.empresa, usuarioId }),
          eq(notificacoesEnviadas.id, notificacaoId),
        ),
      );
    if (linha === undefined)
      return yield* new PlanejamentoPushInexistente({ notificacaoId });
    return linha.planejamentoPush.flatMap(
      (entrega): readonly EntregaPushInterna[] =>
        entrega.estado === "pendente"
          ? [
              {
                trabalho: "notificacao.push",
                empresaId: evento.empresa,
                usuarioId,
                notificacaoId,
                aparelhoId: entrega.aparelhoId,
              },
            ]
          : [],
    );
  });

export const resolverAlvoPush = (
  transacao: TransacaoComContexto,
  mensagem: EntregaPushInterna,
) =>
  Effect.gen(function* () {
    const { empresaId, usuarioId, notificacaoId, aparelhoId } = mensagem;
    const [linha] = yield* transacao.consultas
      .select({
        ...campos,
        planejamentoPush: notificacoesEnviadas.planejamentoPush,
      })
      .from(notificacoesEnviadas)
      .where(
        and(
          doDono({ empresaId, usuarioId }),
          eq(notificacoesEnviadas.id, notificacaoId),
        ),
      )
      .for("update");
    if (linha === undefined)
      return {
        estado: "cancelado" as const,
        motivo: "sem_notificacao" as const,
      };
    const entrega = linha.planejamentoPush.find(
      (item) => item.aparelhoId === aparelhoId,
    );
    if (entrega === undefined)
      return { estado: "cancelado" as const, motivo: "nao_planejado" as const };
    if (entrega.estado === "entregue") return { estado: "entregue" as const };
    if (entrega.estado === "iniciada" || entrega.estado === "falhou")
      return yield* new TentativaPushIndisponivel({
        notificacaoId,
        aparelhoId,
        estado: entrega.estado,
      });
    if (entrega.estado === "cancelado")
      return { estado: "cancelado" as const, motivo: entrega.motivo };
    const cancelar = (motivo: "preferencia" | "sem_aparelho" | "expirado") =>
      transacao.consultas
        .update(notificacoesEnviadas)
        .set({
          planejamentoPush: linha.planejamentoPush.map((item) =>
            item.aparelhoId === aparelhoId
              ? { aparelhoId, estado: "cancelado" as const, motivo }
              : item,
          ),
        })
        .where(
          and(
            doDono({ empresaId, usuarioId }),
            eq(notificacoesEnviadas.id, notificacaoId),
          ),
        )
        .pipe(Effect.as({ estado: "cancelado" as const, motivo }));
    const notificacao = montar(linha);
    const preferencias = yield* preferenciasDoTitular(
      transacao,
      empresaId,
      usuarioId,
    );
    if (!preferencias[notificacao.tipo]) return yield* cancelar("preferencia");
    const [aparelho] = yield* transacao.consultas
      .select({ inscricao: aparelhosNotificacao.inscricao })
      .from(aparelhosNotificacao)
      .where(
        and(
          eq(aparelhosNotificacao.id, aparelhoId),
          eq(aparelhosNotificacao.empresaId, empresaId),
          eq(aparelhosNotificacao.usuarioId, usuarioId),
        ),
      );
    if (aparelho === undefined) return yield* cancelar("sem_aparelho");
    const agora = yield* Clock.currentTimeMillis;
    if (!vigente(aparelho.inscricao, agora)) return yield* cancelar("expirado");
    yield* transacao.consultas
      .update(notificacoesEnviadas)
      .set({
        planejamentoPush: linha.planejamentoPush.map((item) =>
          item.aparelhoId === aparelhoId
            ? { aparelhoId, estado: "iniciada" as const }
            : item,
        ),
      })
      .where(
        and(
          doDono({ empresaId, usuarioId }),
          eq(notificacoesEnviadas.id, notificacaoId),
        ),
      );
    return {
      estado: "enviar" as const,
      inscricao: aparelho.inscricao,
      notificacao,
    };
  });

export const encerrarTentativaPush = (
  transacao: TransacaoComContexto,
  mensagem: EntregaPushInterna,
  desfecho: "entregue" | "inscricao_expirada" | "falhou",
) =>
  Effect.gen(function* () {
    const { empresaId, usuarioId, notificacaoId, aparelhoId } = mensagem;
    const alvo = and(
      doDono({ empresaId, usuarioId }),
      eq(notificacoesEnviadas.id, notificacaoId),
    );
    const [linha] = yield* transacao.consultas
      .select({ planejamentoPush: notificacoesEnviadas.planejamentoPush })
      .from(notificacoesEnviadas)
      .where(alvo)
      .for("update");
    if (linha === undefined)
      return yield* new PlanejamentoPushInexistente({ notificacaoId });
    const entrega = linha.planejamentoPush.find(
      (item) => item.aparelhoId === aparelhoId,
    );
    if (entrega === undefined)
      return yield* new ConfirmacaoPushIncompativel({
        notificacaoId,
        aparelhoId,
        estado: "nao_planejado",
      });
    if (
      (desfecho === "entregue" && entrega.estado === "entregue") ||
      (desfecho === "falhou" && entrega.estado === "falhou") ||
      (desfecho === "inscricao_expirada" &&
        entrega.estado === "cancelado" &&
        entrega.motivo === "expirado")
    )
      return { estado: desfecho };
    if (entrega.estado !== "iniciada")
      return yield* new ConfirmacaoPushIncompativel({
        notificacaoId,
        aparelhoId,
        estado: entrega.estado,
      });
    yield* transacao.consultas
      .update(notificacoesEnviadas)
      .set({
        planejamentoPush: linha.planejamentoPush.map((item) =>
          item.aparelhoId === aparelhoId
            ? desfecho === "inscricao_expirada"
              ? {
                  aparelhoId,
                  estado: "cancelado" as const,
                  motivo: "expirado" as const,
                }
              : { aparelhoId, estado: desfecho }
            : item,
        ),
      })
      .where(alvo);
    return { estado: desfecho };
  });

const concluirTentativaPush = (
  banco: BancoComContexto,
  mensagem: EntregaPushInterna,
  desfecho: "entregue" | "inscricao_expirada" | "falhou",
) =>
  banco
    .executar(
      {
        empresaId: mensagem.empresaId,
        usuarioId: usuarioIdSchema.parse("sistema"),
      },
      (tx) => encerrarTentativaPush(tx, mensagem, desfecho),
    )
    .pipe(Effect.timeout("30 seconds"));

export class FalhaEncerramentoPush extends Data.TaggedError(
  "FalhaEncerramentoPush",
)<{
  readonly mensagem: EntregaPushInterna;
  readonly resultadoEnvio: Exit.Exit<
    ResultadoEnvioWebPush,
    Error | Cause.TimeoutError
  >;
  readonly causa: Effect.Error<ReturnType<typeof concluirTentativaPush>>;
}> {}

export const executarEntregaPush = (
  banco: BancoComContexto,
  mensagem: EntregaPushInterna,
  transporte: EnvioWebPush,
) =>
  Effect.uninterruptibleMask((restaurar) =>
    Effect.gen(function* () {
      const alvo = yield* banco
        .executar(
          {
            empresaId: mensagem.empresaId,
            usuarioId: usuarioIdSchema.parse("sistema"),
          },
          (tx) => resolverAlvoPush(tx, mensagem),
        )
        .pipe(Effect.timeout("30 seconds"));
      if (alvo.estado !== "enviar") return alvo;
      return yield* restaurar(
        Effect.suspend(() =>
          transporte.enviar(alvo.inscricao, alvo.notificacao),
        ).pipe(Effect.timeout("30 seconds")),
      ).pipe(
        Effect.onExit((resultadoEnvio) =>
          concluirTentativaPush(
            banco,
            mensagem,
            Exit.isFailure(resultadoEnvio)
              ? "falhou"
              : resultadoEnvio.value.estado,
          ).pipe(
            Effect.mapError(
              (causa) =>
                new FalhaEncerramentoPush({ mensagem, resultadoEnvio, causa }),
            ),
            Effect.asVoid,
          ),
        ),
      );
    }),
  );
