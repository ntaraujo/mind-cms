import {
  type EntregaPushInterna,
  type EventoDominio,
  type InscricaoPush,
  type Notificacao,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { lerNotificacao, lerPreferencias } from "./caixa";
import { aparelhosNotificacao } from "./schema";

export class FalhaWebPush extends Data.TaggedError("FalhaWebPush")<{
  readonly causa: Error;
}> {}

export interface EnvioWebPush {
  readonly enviar: (
    inscricao: InscricaoPush,
    notificacao: Notificacao,
  ) => Effect.Effect<
    { readonly estado: "entregue" } | { readonly estado: "inscricao_expirada" },
    FalhaWebPush
  >;
}

const vigente = (inscricao: InscricaoPush, agora: number) =>
  inscricao.expirationTime === null || inscricao.expirationTime > agora;

/** Após o commit do item, planeja uma mensagem por aparelho vigente. */
export const planejarEntregasPush = (
  { consultas }: TransacaoComContexto,
  evento: Extract<EventoDominio, { readonly tipo: "notificacao.enviada" }>,
) =>
  Effect.gen(function* () {
    const { usuarioId, notificacaoId } = evento.payload;
    const agora = yield* Clock.currentTimeMillis;
    const aparelhos = yield* consultas
      .select({
        aparelhoId: aparelhosNotificacao.id,
        inscricao: aparelhosNotificacao.inscricao,
      })
      .from(aparelhosNotificacao)
      .where(
        and(
          eq(aparelhosNotificacao.empresaId, evento.empresa),
          eq(aparelhosNotificacao.usuarioId, usuarioId),
        ),
      );
    return aparelhos.flatMap(
      ({ aparelhoId, inscricao }): readonly EntregaPushInterna[] =>
        vigente(inscricao, agora)
          ? [
              {
                trabalho: "notificacao.push",
                empresaId: evento.empresa,
                usuarioId,
                notificacaoId,
                aparelhoId,
              },
            ]
          : [],
    );
  });

type AlvoPush =
  | {
      readonly estado: "enviar";
      readonly inscricao: InscricaoPush;
      readonly notificacao: Notificacao;
    }
  | {
      readonly estado: "cancelado";
      readonly motivo:
        "preferencia" | "sem_aparelho" | "sem_notificacao" | "expirado";
    };

/** Resolve de novo após a fila: alterar preferências ou remover dispositivo vale imediatamente. */
export const resolverAlvoPush = (
  transacao: TransacaoComContexto,
  mensagem: EntregaPushInterna,
): Effect.Effect<AlvoPush, import("../../src/banco/servico").ErroBanco> =>
  Effect.gen(function* () {
    const { empresaId, usuarioId, notificacaoId, aparelhoId } = mensagem;
    const dono = { empresaId, usuarioId };
    const notificacao = yield* lerNotificacao(transacao, dono, notificacaoId);
    if (notificacao === undefined)
      return { estado: "cancelado", motivo: "sem_notificacao" };
    const preferencia = yield* lerPreferencias(transacao, dono);
    if (!preferencia[notificacao.tipo])
      return { estado: "cancelado", motivo: "preferencia" };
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
    if (aparelho === undefined)
      return { estado: "cancelado", motivo: "sem_aparelho" };
    const agora = yield* Clock.currentTimeMillis;
    if (!vigente(aparelho.inscricao, agora))
      return { estado: "cancelado", motivo: "expirado" };
    return { estado: "enviar", inscricao: aparelho.inscricao, notificacao };
  });
