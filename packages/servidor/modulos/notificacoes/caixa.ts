import {
  aparelhoNotificacaoIdSchema,
  preferenciasNotificacaoPadrao,
  type ContextoAutenticado,
  type InscricaoPush,
  type Notificacao,
  type NotificacaoId,
  type PreferenciasNotificacao,
} from "@mind/contrato";
import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  aparelhosNotificacao,
  notificacoesEnviadas,
  preferenciasNotificacao,
} from "./schema";

type Dono = Pick<ContextoAutenticado, "empresaId" | "usuarioId">;

export class AparelhoNaoRegistrado extends Data.TaggedError(
  "AparelhoNaoRegistrado",
)<{}> {}

export const mesmoDono = (dono: Dono) =>
  and(
    eq(notificacoesEnviadas.empresaId, dono.empresaId),
    eq(notificacoesEnviadas.usuarioId, dono.usuarioId),
  );

const preferenciaDoDono = (dono: Dono) =>
  and(
    eq(preferenciasNotificacao.empresaId, dono.empresaId),
    eq(preferenciasNotificacao.usuarioId, dono.usuarioId),
  );

export const registrarAparelho = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
  inscricao: InscricaoPush,
) =>
  Effect.gen(function* () {
    const linhas = yield* consultas
      .insert(aparelhosNotificacao)
      .values({
        empresaId: dono.empresaId,
        usuarioId: dono.usuarioId,
        id: aparelhoNotificacaoIdSchema.parse(crypto.randomUUID()),
        endpoint: inscricao.endpoint,
        inscricao,
      })
      .onConflictDoUpdate({
        target: [
          aparelhosNotificacao.empresaId,
          aparelhosNotificacao.usuarioId,
          aparelhosNotificacao.endpoint,
        ],
        set: { inscricao },
      })
      .returning({ aparelhoId: aparelhosNotificacao.id });
    const primeira = linhas[0];
    if (primeira === undefined) return yield* new AparelhoNaoRegistrado();
    return primeira;
  });

export const ajustarPreferencias = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
  preferencias: PreferenciasNotificacao,
) =>
  Effect.gen(function* () {
    yield* consultas
      .insert(preferenciasNotificacao)
      .values({
        empresaId: dono.empresaId,
        usuarioId: dono.usuarioId,
        preferencias,
      })
      .onConflictDoUpdate({
        target: [
          preferenciasNotificacao.empresaId,
          preferenciasNotificacao.usuarioId,
        ],
        set: { preferencias },
      });
    return preferencias;
  });

export const lerPreferencias = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
) =>
  Effect.gen(function* () {
    const [linha] = yield* consultas
      .select({ preferencias: preferenciasNotificacao.preferencias })
      .from(preferenciasNotificacao)
      .where(preferenciaDoDono(dono));
    // A ausência de sobrescrita é a camada padrão de preferências.
    return linha === undefined
      ? preferenciasNotificacaoPadrao
      : linha.preferencias;
  });

export const camposNotificacao = {
  dados: notificacoesEnviadas.dados,
  lidaEm: notificacoesEnviadas.lidaEm,
  acaoConcluida: notificacoesEnviadas.acaoConcluida,
};

export const montarNotificacao = ({
  dados,
  lidaEm,
  acaoConcluida,
}: {
  readonly dados: Omit<Notificacao, "lidaEm">;
  readonly lidaEm: Date | null;
  readonly acaoConcluida: boolean;
}): Notificacao => ({
  ...dados,
  lidaEm: lidaEm === null ? null : lidaEm.toISOString(),
  acaoRapida: acaoConcluida ? null : dados.acaoRapida,
});

export const lerNotificacao = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
  id: NotificacaoId,
) =>
  Effect.map(
    consultas
      .select(camposNotificacao)
      .from(notificacoesEnviadas)
      .where(and(mesmoDono(dono), eq(notificacoesEnviadas.id, id))),
    (linhas) => linhas.map(montarNotificacao)[0],
  );

export const caixa = ({ consultas }: TransacaoComContexto, dono: Dono) =>
  Effect.map(
    consultas
      .select(camposNotificacao)
      .from(notificacoesEnviadas)
      .where(mesmoDono(dono))
      .orderBy(desc(notificacoesEnviadas.sequencia)),
    (linhas) => {
      const itens = linhas.map(montarNotificacao);
      return {
        itens,
        naoLidas: itens.filter((item) => item.lidaEm === null).length,
      };
    },
  );

const marcar = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
  id: NotificacaoId | null,
  concluirAcao: boolean,
) =>
  Effect.gen(function* () {
    const agora = new Date(yield* Clock.currentTimeMillis);
    const alvo = and(
      mesmoDono(dono),
      id === null ? undefined : eq(notificacoesEnviadas.id, id),
    );
    yield* consultas
      .update(notificacoesEnviadas)
      .set({ lidaEm: agora })
      .where(and(alvo, isNull(notificacoesEnviadas.lidaEm)));
    if (concluirAcao) {
      yield* consultas
        .update(notificacoesEnviadas)
        .set({ acaoConcluida: true })
        .where(alvo);
    }
  });

export const marcarLida = (
  transacao: TransacaoComContexto,
  dono: Dono,
  id: NotificacaoId,
  concluirAcao: boolean,
) =>
  marcar(transacao, dono, id, concluirAcao).pipe(
    Effect.andThen(lerNotificacao(transacao, dono, id)),
  );

export const marcarTodas = (transacao: TransacaoComContexto, dono: Dono) =>
  marcar(transacao, dono, null, false).pipe(
    Effect.andThen(caixa(transacao, dono)),
  );

export const ultimaSequencia = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
) =>
  Effect.map(
    consultas
      .select({ sequencia: notificacoesEnviadas.sequencia })
      .from(notificacoesEnviadas)
      .where(mesmoDono(dono))
      .orderBy(desc(notificacoesEnviadas.sequencia))
      .limit(1),
    (linhas) => linhas[0]?.sequencia,
  );

export const listarDepois = (
  { consultas }: TransacaoComContexto,
  dono: Dono,
  sequencia: bigint,
) =>
  consultas
    .select({
      sequencia: notificacoesEnviadas.sequencia,
      ...camposNotificacao,
    })
    .from(notificacoesEnviadas)
    .where(and(mesmoDono(dono), gt(notificacoesEnviadas.sequencia, sequencia)))
    .orderBy(asc(notificacoesEnviadas.sequencia));
