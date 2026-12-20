import {
  preferenciasNotificacaoPadrao,
  usuarioIdSchema,
  type EntregaPushInterna,
  type EventoDominio,
  type InscricaoPush,
  type Notificacao,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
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

export interface EnvioWebPush {
  readonly enviar: (
    inscricao: InscricaoPush,
    notificacao: Notificacao,
  ) => Effect.Effect<
    { readonly estado: "entregue" } | { readonly estado: "inscricao_expirada" },
    Error
  >;
}

const vigente = (inscricao: InscricaoPush, agora: number) =>
  inscricao.expirationTime === null || inscricao.expirationTime > agora;

export const planejarEntregasPush = (
  { consultas }: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "notificacao.enviada" }>,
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

export const resolverAlvoPush = (
  { consultas }: TransacaoComContexto,
  mensagem: EntregaPushInterna,
) =>
  Effect.gen(function* () {
    const { empresaId, usuarioId, notificacaoId, aparelhoId } = mensagem;
    const [linha] = yield* consultas
      .select(campos)
      .from(notificacoesEnviadas)
      .where(
        and(
          doDono({ empresaId, usuarioId }),
          eq(notificacoesEnviadas.id, notificacaoId),
        ),
      );
    if (linha === undefined)
      return {
        estado: "cancelado" as const,
        motivo: "sem_notificacao" as const,
      };
    const notificacao = montar(linha);
    const [preferencia] = yield* consultas
      .select({ valor: preferenciasNotificacao.preferencias })
      .from(preferenciasNotificacao)
      .where(
        and(
          eq(preferenciasNotificacao.empresaId, empresaId),
          eq(preferenciasNotificacao.usuarioId, usuarioId),
        ),
      );
    const valor =
      preferencia === undefined
        ? preferenciasNotificacaoPadrao
        : preferencia.valor;
    if (!valor[notificacao.tipo])
      return { estado: "cancelado" as const, motivo: "preferencia" as const };
    const [aparelho] = yield* consultas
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
      return { estado: "cancelado" as const, motivo: "sem_aparelho" as const };
    const agora = yield* Clock.currentTimeMillis;
    if (!vigente(aparelho.inscricao, agora))
      return { estado: "cancelado" as const, motivo: "expirado" as const };
    return {
      estado: "enviar" as const,
      inscricao: aparelho.inscricao,
      notificacao,
    };
  });

export const executarEntregaPush = (
  banco: BancoComContexto,
  mensagem: EntregaPushInterna,
  transporte: EnvioWebPush,
) =>
  Effect.gen(function* () {
    const alvo = yield* banco.executar(
      {
        empresaId: mensagem.empresaId,
        usuarioId: usuarioIdSchema.parse("sistema"),
      },
      (tx) => resolverAlvoPush(tx, mensagem),
    );
    if (alvo.estado === "cancelado") return alvo;
    return yield* transporte
      .enviar(alvo.inscricao, alvo.notificacao)
      .pipe(Effect.timeout("30 seconds"));
  });
