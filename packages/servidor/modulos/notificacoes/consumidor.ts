import type { EventoDominio } from "@mind/contrato";
import { Clock, Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import type { FontesNotificacoes, RepositorioNotificacoes } from "./portas";

const dataDoEncontro = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export const consumirPrioridadeDefinida = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "prioridade.definida" }>,
  repositorio: Pick<RepositorioNotificacoes, "registrarFato" | "criar">,
) =>
  Effect.gen(function* () {
    const { usuarioId, cursoId, textoVisivel } = evento.payload;
    if (!(yield* repositorio.registrarFato(transacao, evento, usuarioId)))
      return;
    yield* repositorio.criar(transacao, evento, usuarioId, {
      tipo: "prioridade",
      titulo: "Uma prioridade para você",
      texto:
        textoVisivel === null
          ? "Você tem um curso recomendado para conhecer."
          : textoVisivel,
      destino: { tipo: "curso", cursoId },
      acaoRapida: null,
    });
  });

export const consumirInscricaoConfirmada = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "inscricao.confirmada" }>,
  repositorio: Pick<
    RepositorioNotificacoes,
    "registrarFato" | "confirmarInscricao" | "criar"
  >,
) =>
  Effect.gen(function* () {
    const { usuarioId, eventoId } = evento.payload;
    if (!(yield* repositorio.registrarFato(transacao, evento, usuarioId)))
      return;
    yield* repositorio.confirmarInscricao(
      transacao,
      evento.empresa,
      usuarioId,
      eventoId,
    );
    yield* repositorio.criar(transacao, evento, usuarioId, {
      tipo: "evento",
      titulo: "Presença confirmada",
      texto: "Seu ingresso para o encontro está pronto.",
      destino: { tipo: "evento", eventoId },
      acaoRapida: null,
    });
  });

export type FatoNotificacao = Extract<
  EventoDominio,
  {
    tipo:
      | "prioridade.definida"
      | "inscricao.confirmada"
      | "evento.agendado"
      | "aula.concluida";
  }
>;

const tiposFatoNotificacao = {
  "prioridade.definida": true,
  "inscricao.confirmada": true,
  "evento.agendado": true,
  "aula.concluida": true,
} satisfies Record<FatoNotificacao["tipo"], true>;

export const ehFatoNotificacao = (
  evento: EventoDominio,
): evento is FatoNotificacao =>
  Object.hasOwn(tiposFatoNotificacao, evento.tipo);

export const ehNotificacaoIndividual = (evento: EventoDominio) =>
  ehFatoNotificacao(evento) && evento.tipo !== "evento.agendado";

export const consumirNotificacao = (
  transacao: TransacaoComContexto,
  evento: Exclude<FatoNotificacao, { tipo: "evento.agendado" }>,
  repositorio: RepositorioNotificacoes,
  fontes: Pick<FontesNotificacoes, "lembreteDaAula">,
) =>
  Effect.gen(function* () {
    switch (evento.tipo) {
      case "prioridade.definida":
        return yield* consumirPrioridadeDefinida(
          transacao,
          evento,
          repositorio,
        );
      case "inscricao.confirmada":
        return yield* consumirInscricaoConfirmada(
          transacao,
          evento,
          repositorio,
        );
      case "aula.concluida": {
        if (
          !(yield* repositorio.registrarFato(
            transacao,
            evento,
            evento.payload.usuarioId,
          ))
        )
          return;
        const aceita = yield* repositorio.aceita(
          transacao,
          evento.empresa,
          evento.payload.usuarioId,
          "lembrete_reflexao",
        );
        if (!aceita) return;
        const lembrete = yield* fontes
          .lembreteDaAula(evento)
          .pipe(Effect.timeout("30 seconds"));
        if (lembrete === null) return;
        yield* repositorio.criar(transacao, evento, evento.payload.usuarioId, {
          tipo: "lembrete_reflexao",
          titulo: `Conseguiu aplicar? «${lembrete.titulo}»`,
          texto: lembrete.acao,
          destino: { tipo: "aula", aulaId: evento.payload.aulaId },
          acaoRapida: null,
        });
        return;
      }
    }
    const fatoNaoTratado: never = evento;
    return fatoNaoTratado;
  });

export const consumirAgenda = (
  transacao: TransacaoComContexto,
  evento: Extract<FatoNotificacao, { tipo: "evento.agendado" }>,
  repositorio: RepositorioNotificacoes,
  alunosElegiveis: FontesNotificacoes["alunosElegiveis"],
) =>
  Effect.gen(function* () {
    if (!(yield* repositorio.registrarAgenda(transacao, evento))) return;
    const resumo = evento.payload;
    const agora = yield* Clock.currentTimeMillis;
    if (Date.parse(resumo.inicio) + resumo.duracaoMinutos * 60_000 <= agora)
      return;
    const usuarios = yield* alunosElegiveis(evento).pipe(
      Effect.timeout("30 seconds"),
    );
    for (const usuarioId of [...new Set(usuarios)].sort()) {
      if (!(yield* repositorio.registrarFato(transacao, evento, usuarioId)))
        continue;
      const aceita = yield* repositorio.aceita(
        transacao,
        evento.empresa,
        usuarioId,
        "evento",
      );
      if (!aceita) continue;
      const inscrito = yield* repositorio.inscrito(
        transacao,
        evento.empresa,
        usuarioId,
        resumo.id,
      );
      yield* repositorio.criar(transacao, evento, usuarioId, {
        tipo: "evento",
        titulo: `Novo encontro: ${resumo.titulo}`,
        texto: `${dataDoEncontro.format(new Date(resumo.inicio))} · ${resumo.local}.`,
        destino: { tipo: "evento", eventoId: resumo.id },
        acaoRapida: inscrito
          ? null
          : { tipo: "confirmar_presenca", eventoId: resumo.id },
      });
    }
  });
