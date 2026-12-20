import {
  eventoDominioIdSchema,
  notificacaoIdSchema,
  preferenciasNotificacaoPadrao,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoDominio,
  type EventoDominioId,
  type Notificacao,
  type UsuarioId,
  type AulaId,
  type JornadaId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";

import { mesmoDono } from "./caixa";
import {
  encontrosConfirmadosNotificacao,
  notificacoesEnviadas,
  preferenciasNotificacao,
} from "./schema";

export class FalhaLeituraNotificacao extends Data.TaggedError(
  "FalhaLeituraNotificacao",
)<{ readonly causa: Error }> {}

/** Projeção publicada e autorizada pelo dono, não uma sessão ou consulta de banco. */
export type FonteLembreteReflexao = (
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
  aulaId: AulaId,
) => Effect.Effect<
  { readonly titulo: string; readonly acao: string } | null,
  FalhaLeituraNotificacao
>;

export interface FontesNotificacao {
  readonly alunosElegiveis: (
    empresaId: EmpresaId,
    jornadaId: JornadaId,
  ) => Effect.Effect<readonly UsuarioId[], FalhaLeituraNotificacao>;
  readonly lembreteDaAula: FonteLembreteReflexao;
}

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_LEMBRETE_MS = 10 * DIA_MS;
const dataDoEncontro = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
});

const gravar = (
  transacao: TransacaoComContexto,
  {
    empresaId,
    usuarioId,
  }: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
  sequencia: bigint,
  origem: EventoDominioId,
  ocorridaEm: string,
  agora: number,
  dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
  encontro: EventoAoVivoId | null,
) =>
  Effect.gen(function* () {
    const id = notificacaoIdSchema.parse(crypto.randomUUID());
    const lidaEm =
      agora - Date.parse(ocorridaEm) > DIA_MS ? new Date(ocorridaEm) : null;
    const gravadas = yield* transacao.consultas
      .insert(notificacoesEnviadas)
      .values({
        empresaId,
        usuarioId,
        origem,
        sequencia,
        id,
        encontro,
        lidaEm,
        dados: { ...dados, id, criadaEm: ocorridaEm },
      })
      .onConflictDoNothing({
        target: [
          notificacoesEnviadas.empresaId,
          notificacoesEnviadas.usuarioId,
          notificacoesEnviadas.origem,
        ],
      })
      .returning({ id: notificacoesEnviadas.id });
    if (gravadas.length === 0) return;
    yield* transacao.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      versao: 1,
      empresa: empresaId,
      ocorridoEm: new Date(agora).toISOString(),
      tipo: "notificacao.enviada",
      payload: { notificacaoId: id, usuarioId, tipo: dados.tipo },
    });
  });

class PreferenciaNaoRetornada extends Data.TaggedError(
  "PreferenciaNaoRetornada",
)<{}> {}

/**
 * Serializa escritas para o mesmo aluno por meio da sua linha de preferências.
 * Isso torna a sequência persistida segura para retomada mesmo sob concorrência.
 */
const estadoEmOrdem = (
  { consultas }: TransacaoComContexto,
  dono: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
) =>
  Effect.gen(function* () {
    const [linha] = yield* consultas
      .insert(preferenciasNotificacao)
      .values({ ...dono, preferencias: preferenciasNotificacaoPadrao })
      .onConflictDoUpdate({
        target: [
          preferenciasNotificacao.empresaId,
          preferenciasNotificacao.usuarioId,
        ],
        set: { usuarioId: dono.usuarioId },
      })
      .returning({
        preferencias: preferenciasNotificacao.preferencias,
        sequencia: preferenciasNotificacao.sequencia,
      });
    if (linha === undefined) return yield* new PreferenciaNaoRetornada();
    const sequencia = linha.sequencia + 1n;
    yield* consultas
      .update(preferenciasNotificacao)
      .set({ sequencia })
      .where(
        and(
          eq(preferenciasNotificacao.empresaId, dono.empresaId),
          eq(preferenciasNotificacao.usuarioId, dono.usuarioId),
        ),
      );
    return { preferencias: linha.preferencias, sequencia };
  });

/** A inscrição já contém todos os dados necessários; não consulta outro módulo. */
export const consumirInscricaoConfirmada = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "inscricao.confirmada" }>,
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    const { usuarioId, eventoId } = evento.payload;
    const dono = { empresaId: evento.empresa, usuarioId };
    const { preferencias, sequencia } = yield* estadoEmOrdem(transacao, dono);
    yield* transacao.consultas
      .insert(encontrosConfirmadosNotificacao)
      .values({ ...dono, eventoId })
      .onConflictDoNothing();
    yield* transacao.consultas
      .update(notificacoesEnviadas)
      .set({ acaoConcluida: true })
      .where(and(mesmoDono(dono), eq(notificacoesEnviadas.encontro, eventoId)));
    if (!preferencias.evento) return;
    yield* gravar(
      transacao,
      dono,
      sequencia,
      evento.id,
      evento.ocorridoEm,
      agora,
      {
        tipo: "evento",
        titulo: "Presença confirmada",
        texto: "Seu ingresso para o encontro está pronto.",
        destino: { tipo: "evento", eventoId },
        acaoRapida: null,
      },
      eventoId,
    );
  });

/** Mesmo recibo do dispatcher; o dono de Conteúdo fornece apenas o Aplique autorizado. */
export const consumirLembreteReflexao = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "aula.concluida" }>,
  lerLembrete: FonteLembreteReflexao,
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    if (agora - Date.parse(evento.ocorridoEm) > JANELA_LEMBRETE_MS) return;
    const { usuarioId, aulaId } = evento.payload;
    const dono = { empresaId: evento.empresa, usuarioId };
    const { preferencias, sequencia } = yield* estadoEmOrdem(transacao, dono);
    if (!preferencias.lembrete_reflexao) return;
    const lembrete = yield* lerLembrete(evento.empresa, usuarioId, aulaId).pipe(
      Effect.timeout("30 seconds"),
    );
    if (lembrete === null) return;
    yield* gravar(
      transacao,
      dono,
      sequencia,
      evento.id,
      evento.ocorridoEm,
      agora,
      {
        tipo: "lembrete_reflexao",
        titulo: `Conseguiu aplicar? «${lembrete.titulo}»`,
        texto: lembrete.acao,
        destino: { tipo: "aula", aulaId },
        acaoRapida: null,
      },
      null,
    );
  });

export const consumirNotificacao = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
  fontes: FontesNotificacao,
) =>
  Effect.gen(function* () {
    if (evento.tipo === "inscricao.confirmada")
      return yield* consumirInscricaoConfirmada(transacao, evento);
    switch (evento.tipo) {
      case "evento.agendado": {
        const agora = yield* Clock.currentTimeMillis;
        const resumo = evento.payload;
        if (Date.parse(resumo.inicio) + resumo.duracaoMinutos * 60_000 <= agora)
          return;
        const destinatarios = yield* fontes
          .alunosElegiveis(evento.empresa, resumo.jornadaId)
          .pipe(Effect.timeout("30 seconds"));
        // Ordem estável de aquisição para eventos concorrentes com vários alunos.
        for (const usuarioId of [...new Set(destinatarios)].sort()) {
          const dono = { empresaId: evento.empresa, usuarioId };
          const { preferencias, sequencia } = yield* estadoEmOrdem(
            transacao,
            dono,
          );
          if (!preferencias.evento) continue;
          const anteriores = yield* transacao.consultas
            .select({ eventoId: encontrosConfirmadosNotificacao.eventoId })
            .from(encontrosConfirmadosNotificacao)
            .where(
              and(
                eq(encontrosConfirmadosNotificacao.empresaId, dono.empresaId),
                eq(encontrosConfirmadosNotificacao.usuarioId, dono.usuarioId),
                eq(encontrosConfirmadosNotificacao.eventoId, resumo.id),
              ),
            );
          yield* gravar(
            transacao,
            dono,
            sequencia,
            evento.id,
            evento.ocorridoEm,
            agora,
            {
              tipo: "evento",
              titulo: `Novo encontro: ${resumo.titulo}`,
              texto: `${dataDoEncontro.format(new Date(resumo.inicio))} · ${resumo.local}.`,
              destino: { tipo: "evento", eventoId: resumo.id },
              acaoRapida:
                anteriores.length === 0
                  ? { tipo: "confirmar_presenca", eventoId: resumo.id }
                  : null,
            },
            resumo.id,
          );
        }
        return;
      }
      case "aula.concluida":
        return yield* consumirLembreteReflexao(
          transacao,
          evento,
          fontes.lembreteDaAula,
        );
      default:
        return;
    }
  });
