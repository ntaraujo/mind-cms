import { ORPCError, streamToEventIterator } from "@orpc/server";
import { Data, Effect, Queue, Stream } from "effect";

import {
  contrato,
  marcaAuditoria,
  aparelhoNotificacaoIdSchema,
  notificacaoIdSchema,
  preferenciasNotificacaoPadrao,
  type AparelhoNotificacaoId,
  type ClienteContrato,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoAoVivoResumo,
  type EventoDaEmpresa,
  type EventoDominio,
  type EventoDominioId,
  type FalhaConsumoEventoMock,
  type LeiturasNotificacoes,
  type InscricaoPush,
  type Notificacao,
  type NotificacaoId,
  type PreferenciasNotificacao,
  type UsuarioId,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import type { Definidores } from "./contexto";
import type { EventoMock, IngressoMock } from "./eventos-ao-vivo-dados";
import type { SaidaEventos } from "./saida";

const DIA_MS = 24 * 60 * 60 * 1000;
/** Lembrete de aula concluída há mais tempo que isso já não faz sentido. */
const JANELA_LEMBRETE_MS = 10 * DIA_MS;
/** O que chegou antes disso, na partida, já aparece como lido. */
const JANELA_NAO_LIDA_MS = DIA_MS;

const terminou = (resumo: EventoAoVivoResumo, agora: Date) =>
  Date.parse(resumo.inicio) + resumo.duracaoMinutos * 60 * 1000 <=
  agora.getTime();

const dataDoEncontro = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

interface CaixaDoAluno {
  readonly itens: Notificacao[];
  preferencias: PreferenciasNotificacao;
  readonly ouvintes: Set<(notificacao: Notificacao) => void>;
  readonly acoesOriginais: Set<NotificacaoId>;
  readonly aparelhos: Map<
    string,
    { id: AparelhoNotificacaoId; inscricao: InscricaoPush }
  >;
}

/** A confirmação de presença não respondeu dentro do prazo. */
export class PrazoConfirmacaoPresenca extends Data.TaggedError(
  "PrazoConfirmacaoPresenca",
)<{ readonly prazo: string }> {}

/** A confirmação de presença pela rota de Eventos ao vivo falhou. */
export class FalhaConfirmacaoPresenca extends Data.TaggedError(
  "FalhaConfirmacaoPresenca",
)<{ readonly causa: unknown }> {}

type FatoEntrega = Extract<
  EventoDominio,
  {
    tipo:
      | "prioridade.definida"
      | "inscricao.confirmada"
      | "evento.agendado"
      | "aula.concluida";
  }
>;

type LerLembrete =
  ClienteContrato["conteudoFatoServico"]["lembretePorConclusao"];

export interface PortasNotificacoesMock extends LeiturasNotificacoes {
  readonly saida: Pick<
    SaidaEventos,
    "eventos" | "registrarNotificacao" | "registrar"
  >;
  readonly comDadosDeEntrega: (
    evento: FatoEntrega,
    signal: AbortSignal,
    consumir: (ler: LerLembrete) => Effect.Effect<void, Error>,
  ) => Effect.Effect<void, FalhaConsumoEventoMock>;
  readonly eventosAoVivo: Pick<ClienteContrato["eventosAoVivo"], "inscrever">;
}

/**
 * Notificações em memória. Consome os eventos da saída (agenda, inscrição
 * e aula concluída) uma vez por id e entrega cada
 * notificação nova a quem está acompanhando, sem consulta periódica. As
 * inscrições que usa são projeções dos próprios eventos; a ação
 * rápida confirma presença pela rota pública de Eventos ao vivo.
 */
export const criarMockNotificacoes = (
  { autenticada }: Definidores,
  {
    saida,
    alunosElegiveis,
    comDadosDeEntrega,
    eventosAoVivo,
  }: PortasNotificacoesMock,
  demonstracao: {
    eventos: readonly EventoMock[];
    ingressos: readonly IngressoMock[];
  },
) => {
  const caixas = new Map<string, CaixaDoAluno>();
  const removidos = new Set<string>();
  const processados = new Set<EventoDominioId>();
  const pendentes = new Map<
    EventoDominioId,
    { empresaId: EmpresaId; instante: Date }
  >();
  const destinatariosAgenda = new Map<EventoDominioId, readonly UsuarioId[]>();
  const concluidosAgenda = new Map<EventoDominioId, Set<UsuarioId>>();
  const entregas = new Map<
    EventoDominioId,
    Map<
      UsuarioId,
      {
        notificacao: Notificacao | null;
        registrada: boolean;
        ouvintes: Set<(notificacao: Notificacao) => void>;
      }
    >
  >();
  const inscricoes = new Map<
    string,
    { empresaId: EmpresaId; usuarioId: UsuarioId }
  >();
  const inscricao = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    eventoId: EventoAoVivoId,
  ) => JSON.stringify([empresaId, usuarioId, eventoId]);
  let sequencia = 0;

  const caixaDe = (empresaId: EmpresaId, usuarioId: UsuarioId) => {
    const chave = JSON.stringify([empresaId, usuarioId]);
    const existente = caixas.get(chave);
    if (existente !== undefined) return existente;
    const nova: CaixaDoAluno = {
      itens: [],
      preferencias: preferenciasNotificacaoPadrao,
      ouvintes: new Set(),
      acoesOriginais: new Set(),
      aparelhos: new Map(),
    };
    caixas.set(chave, nova);
    return nova;
  };

  const guardar = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
    criadaEm: Date,
    agora: Date,
  ) => {
    const caixa = caixaDe(empresaId, usuarioId);
    if (!caixa.preferencias[dados.tipo]) return null;
    sequencia += 1;
    const notificacao: Notificacao = {
      ...dados,
      id: notificacaoIdSchema.parse(`notificacao-${sequencia}`),
      criadaEm: criadaEm.toISOString(),
      lidaEm:
        agora.getTime() - criadaEm.getTime() > JANELA_NAO_LIDA_MS
          ? criadaEm.toISOString()
          : null,
    };
    caixa.itens.push(notificacao);
    if (notificacao.acaoRapida !== null)
      caixa.acoesOriginais.add(notificacao.id);
    return notificacao;
  };

  const entregar = (
    evento: EventoDaEmpresa,
    usuarioId: UsuarioId,
    dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
    agora: Date,
  ) => {
    let destinatarios = entregas.get(evento.id);
    if (destinatarios === undefined) {
      destinatarios = new Map();
      entregas.set(evento.id, destinatarios);
    }
    let entrega = destinatarios.get(usuarioId);
    if (entrega === undefined) {
      entrega = {
        notificacao: guardar(
          evento.empresa,
          usuarioId,
          dados,
          new Date(evento.ocorridoEm),
          agora,
        ),
        registrada: false,
        ouvintes: new Set(),
      };
      destinatarios.set(usuarioId, entrega);
    }
    const { notificacao } = entrega;
    if (notificacao === null) return;
    if (!entrega.registrada) {
      saida.registrarNotificacao(evento.empresa, agora, {
        notificacaoId: notificacao.id,
        usuarioId,
        tipo: dados.tipo,
      });
      entrega.registrada = true;
    }
    for (const ouvinte of caixaDe(evento.empresa, usuarioId).ouvintes) {
      if (entrega.ouvintes.has(ouvinte)) continue;
      ouvinte(notificacao);
      entrega.ouvintes.add(ouvinte);
    }
  };

  const dadosDoEncontro = (resumo: EventoAoVivoResumo, inscrito: boolean) => ({
    tipo: "evento" as const,
    titulo: resumo.titulo,
    texto: `${dataDoEncontro.format(new Date(resumo.inicio))} · ${resumo.local}.`,
    destino: { tipo: "evento" as const, eventoId: resumo.id },
    acaoRapida: inscrito
      ? null
      : { tipo: "confirmar_presenca" as const, eventoId: resumo.id },
  });

  for (const { empresaId, usuarioId, ingresso } of demonstracao.ingressos) {
    inscricoes.set(inscricao(empresaId, usuarioId, ingresso.eventoId), {
      empresaId,
      usuarioId,
    });
  }
  const inicioDemonstracao = new Date();
  const iniciarEncontro = ({ empresaId, resumo }: EventoMock) =>
    Effect.gen(function* () {
      if (terminou(resumo, inicioDemonstracao)) return;
      const alunos = yield* alunosElegiveis(empresaId, resumo);
      for (const usuarioId of alunos) {
        guardar(
          empresaId,
          usuarioId,
          dadosDoEncontro(
            resumo,
            inscricoes.has(inscricao(empresaId, usuarioId, resumo.id)),
          ),
          inicioDemonstracao,
          inicioDemonstracao,
        );
      }
    });

  /** A ação rápida some quando a presença já está confirmada. */
  const retirarAcao = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    eventoId: EventoAoVivoId,
  ) => {
    const caixa = caixaDe(empresaId, usuarioId);
    caixa.itens.forEach((item, indice) => {
      if (
        item.acaoRapida !== null &&
        item.acaoRapida.tipo === "confirmar_presenca" &&
        item.acaoRapida.eventoId === eventoId
      ) {
        caixa.itens[indice] = { ...item, acaoRapida: null };
      }
    });
  };

  const excluir = (evento: EventoDominio) => {
    if (evento.tipo !== "privacidade.exclusao_solicitada") return undefined;
    const { usuarioId } = evento.payload;
    const chave = JSON.stringify([evento.empresa, usuarioId]);
    removidos.add(chave);
    caixas.delete(chave);
    for (const [id, pendente] of pendentes) {
      if (pendente.empresaId !== evento.empresa) continue;
      entregas.get(id)?.delete(usuarioId);
      concluidosAgenda.get(id)?.delete(usuarioId);
      const destinatarios = destinatariosAgenda.get(id);
      if (destinatarios !== undefined)
        destinatariosAgenda.set(
          id,
          destinatarios.filter((aluno) => aluno !== usuarioId),
        );
    }
    for (const [id, registro] of inscricoes) {
      if (
        registro.empresaId === evento.empresa &&
        registro.usuarioId === usuarioId
      )
        inscricoes.delete(id);
    }
    return undefined;
  };

  const processar = (
    evento: FatoEntrega,
    agora: Date,
    lerLembrete: LerLembrete,
    signal: AbortSignal,
  ) =>
    Effect.gen(function* () {
      const removido = (usuarioId: UsuarioId) =>
        removidos.has(JSON.stringify([evento.empresa, usuarioId]));
      if (
        evento.tipo !== "evento.agendado" &&
        removido(evento.payload.usuarioId)
      )
        return;
      switch (evento.tipo) {
        case "prioridade.definida": {
          const { usuarioId, cursoId, textoVisivel } = evento.payload;
          entregar(
            evento,
            usuarioId,
            {
              tipo: "prioridade",
              titulo: "Uma prioridade para você",
              texto:
                textoVisivel === null
                  ? "Você tem um curso recomendado para conhecer."
                  : textoVisivel,
              destino: { tipo: "curso", cursoId },
              acaoRapida: null,
            },
            agora,
          );
          return;
        }
        case "evento.agendado": {
          const resumo = evento.payload;
          const instanteAgenda = new Date();
          if (terminou(resumo, instanteAgenda)) return;
          const elegiveis = yield* alunosElegiveis(evento.empresa, resumo);
          if (signal.aborted)
            return yield* Effect.fail(
              new Error("Entrega interrompida", { cause: signal.reason }),
            );
          let destinatarios = destinatariosAgenda.get(evento.id);
          if (destinatarios === undefined) {
            destinatarios = elegiveis;
            destinatariosAgenda.set(evento.id, destinatarios);
          }
          const vigentes = new Set(elegiveis);
          let concluidos = concluidosAgenda.get(evento.id);
          if (concluidos === undefined) {
            concluidos = new Set();
            concluidosAgenda.set(evento.id, concluidos);
          }
          const falhas: Error[] = [];
          for (const usuarioId of destinatarios) {
            if (
              !vigentes.has(usuarioId) ||
              concluidos.has(usuarioId) ||
              removido(usuarioId)
            )
              continue;
            const concluidosDoEvento = concluidos;
            yield* Effect.try({
              try: () => {
                const inscrito = inscricoes.has(
                  inscricao(evento.empresa, usuarioId, resumo.id),
                );
                entregar(
                  evento,
                  usuarioId,
                  dadosDoEncontro(resumo, inscrito),
                  instanteAgenda,
                );
                concluidosDoEvento.add(usuarioId);
              },
              catch: (causa) =>
                new Error("Falha de notificação do encontro", {
                  cause: causa,
                }),
            }).pipe(
              Effect.catch((falha) =>
                Effect.sync(() => {
                  falhas.push(falha);
                }),
              ),
            );
          }
          if (falhas.length > 0)
            return yield* Effect.fail(
              new AggregateError(falhas, "Falha de notificações do evento"),
            );
          return;
        }
        case "inscricao.confirmada": {
          const { usuarioId, eventoId } = evento.payload;
          inscricoes.set(inscricao(evento.empresa, usuarioId, eventoId), {
            empresaId: evento.empresa,
            usuarioId,
          });
          retirarAcao(evento.empresa, usuarioId, eventoId);
          entregar(
            evento,
            usuarioId,
            {
              tipo: "evento",
              titulo: "Presença confirmada",
              texto: "Seu ingresso para o encontro está pronto.",
              destino: { tipo: "evento", eventoId },
              acaoRapida: null,
            },
            agora,
          );
          return;
        }
        case "aula.concluida": {
          const { usuarioId, aulaId } = evento.payload;
          if (
            agora.getTime() - Date.parse(evento.ocorridoEm) >
            JANELA_LEMBRETE_MS
          ) {
            return;
          }
          if (
            !caixaDe(evento.empresa, usuarioId).preferencias.lembrete_reflexao
          )
            return;
          const lembrete = yield* Effect.tryPromise(() =>
            lerLembrete(undefined, { signal }),
          );
          if (signal.aborted)
            return yield* Effect.fail(
              new Error("Entrega interrompida", { cause: signal.reason }),
            );
          if (lembrete === null || removido(usuarioId)) return;
          entregar(
            evento,
            usuarioId,
            {
              tipo: "lembrete_reflexao",
              titulo: `Conseguiu aplicar? «${lembrete.titulo}»`,
              texto: lembrete.acao,
              destino: { tipo: "aula", aulaId },
              acaoRapida: null,
            },
            agora,
          );
          return;
        }
      }
    });

  const consumir = (evento: FatoEntrega, signal: AbortSignal) =>
    Effect.suspend(() => {
      if (processados.has(evento.id)) return Effect.void;
      let pendente = pendentes.get(evento.id);
      if (pendente === undefined) {
        pendente = { empresaId: evento.empresa, instante: new Date() };
        pendentes.set(evento.id, pendente);
      }
      const { instante } = pendente;
      return comDadosDeEntrega(evento, signal, (ler) =>
        processar(evento, instante, ler, signal),
      ).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            processados.add(evento.id);
            pendentes.delete(evento.id);
            entregas.delete(evento.id);
            destinatariosAgenda.delete(evento.id);
            concluidosAgenda.delete(evento.id);
          }),
        ),
      );
    });

  const receber = (evento: EventoDominio, signal: AbortSignal) => {
    switch (evento.tipo) {
      case "evento.agendado":
      case "inscricao.confirmada":
      case "aula.concluida":
      case "prioridade.definida":
        return consumir(evento, signal);
      default:
        return Effect.void;
    }
  };

  const naoLidas = (contexto: ContextoAutenticado) =>
    caixaDe(contexto.empresaId, contexto.usuarioId).itens.filter(
      (item) => item.lidaEm === null,
    ).length;
  const ultimoId = (contexto: ContextoAutenticado) => {
    const ultimo = caixaDe(contexto.empresaId, contexto.usuarioId).itens.at(-1);
    return ultimo === undefined ? null : ultimo.id;
  };

  const apresentarPreferencias = (preferencias: PreferenciasNotificacao) => ({
    evento: preferencias.evento,
    lembrete_reflexao: preferencias.lembrete_reflexao,
    prioridade: preferencias.prioridade,
  });

  const apresentarDestino = (destino: Notificacao["destino"]) => {
    switch (destino.tipo) {
      case "evento":
        return { tipo: destino.tipo, eventoId: destino.eventoId };
      case "aula":
        return { tipo: destino.tipo, aulaId: destino.aulaId };
      case "curso":
        return { tipo: destino.tipo, cursoId: destino.cursoId };
    }
  };

  const apresentarAviso = (aviso: Notificacao) => ({
    id: aviso.id,
    tipo: aviso.tipo,
    titulo: aviso.titulo,
    texto: aviso.texto,
    criadaEm: aviso.criadaEm,
    lidaEm: aviso.lidaEm,
    destino: apresentarDestino(aviso.destino),
    acaoRapida:
      aviso.acaoRapida === null
        ? null
        : {
            tipo: aviso.acaoRapida.tipo,
            eventoId: aviso.acaoRapida.eventoId,
          },
  });

  const marcar = (contexto: ContextoAutenticado, notificacao: Notificacao) => {
    const caixa = caixaDe(contexto.empresaId, contexto.usuarioId);
    const indice = caixa.itens.findIndex((item) => item.id === notificacao.id);
    const atualizada: Notificacao =
      notificacao.lidaEm === null
        ? { ...notificacao, lidaEm: new Date().toISOString() }
        : notificacao;
    caixa.itens[indice] = atualizada;
    return apresentarAviso(atualizada);
  };

  const rotas = contrato.notificacoes;
  // Os eventos que a saída já tinha são consumidos uma vez antes de as rotas
  // existirem; a falha desse consumo inicial é a falha da montagem.
  const iniciar = (evento: EventoDominio) => {
    excluir(evento);
    const tentativa = new AbortController();
    return receber(evento, tentativa.signal).pipe(
      Effect.timeout("8 seconds"),
      Effect.ensuring(Effect.sync(() => tentativa.abort())),
    );
  };
  /**
   * A leitura sensível de cada rota de avisos. No servidor, o registro entra
   * na transação da própria leitura; o mock registra no início da rota.
   */
  const registrarLeitura = (
    contexto: ContextoAutenticado,
    rota:
      | "caixa"
      | "marcarLida"
      | "marcarTodasLidas"
      | "acaoRapida"
      | "preferencias"
      | "acompanhar",
  ) =>
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao: "leitura_sensivel",
        recurso: rotas[rota][marcaAuditoria].recurso,
      },
    });
  return Effect.forEach(demonstracao.eventos, iniciarEncontro, {
    discard: true,
  }).pipe(
    Effect.andThen(() =>
      Effect.forEach(saida.eventos, iniciar, { discard: true }),
    ),
    Effect.as({
      excluir,
      consumir,
      router: {
        registrarAparelho: autenticada(rotas.registrarAparelho).handler(
          ({ context, input }) => {
            const aparelhos = caixaDe(
              context.empresaId,
              context.usuarioId,
            ).aparelhos;
            const existente = aparelhos.get(input.endpoint);
            if (existente !== undefined) {
              aparelhos.set(input.endpoint, {
                id: existente.id,
                inscricao: input,
              });
              return { aparelhoId: existente.id };
            }
            const id = aparelhoNotificacaoIdSchema.parse(crypto.randomUUID());
            aparelhos.set(input.endpoint, { id, inscricao: input });
            return { aparelhoId: id };
          },
        ),
        caixa: autenticada(rotas.caixa).handler(({ context, input }) => {
          registrarLeitura(context, "caixa");
          const pagina = paginar(
            caixaDe(context.empresaId, context.usuarioId).itens,
            (item) => ({ instante: item.criadaEm, id: item.id }),
            input,
          );
          return {
            naoLidas: naoLidas(context),
            cursor: ultimoId(context),
            itens: pagina.itens.map(apresentarAviso),
            proximoCursor: pagina.proximoCursor,
          };
        }),
        marcarLida: autenticada(rotas.marcarLida).handler(
          ({ context, input, errors }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                registrarLeitura(context, "marcarLida");
                const notificacao = caixaDe(
                  context.empresaId,
                  context.usuarioId,
                ).itens.find((item) => item.id === input.notificacaoId);
                if (notificacao === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                return marcar(context, notificacao);
              }),
            ),
        ),
        marcarTodasLidas: autenticada(rotas.marcarTodasLidas).handler(
          ({ context }) => {
            registrarLeitura(context, "marcarTodasLidas");
            for (const item of [
              ...caixaDe(context.empresaId, context.usuarioId).itens,
            ]) {
              marcar(context, item);
            }
            return { naoLidas: naoLidas(context) };
          },
        ),
        acaoRapida: autenticada(rotas.acaoRapida).handler(
          ({ context, input, errors, signal }) =>
            Effect.runPromise(
              Effect.gen(function* () {
                registrarLeitura(context, "acaoRapida");
                const notificacao = caixaDe(
                  context.empresaId,
                  context.usuarioId,
                ).itens.find((item) => item.id === input.notificacaoId);
                if (notificacao === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                const { acaoRapida } = notificacao;
                if (acaoRapida === null) {
                  if (
                    caixaDe(
                      context.empresaId,
                      context.usuarioId,
                    ).acoesOriginais.has(notificacao.id)
                  )
                    return marcar(context, notificacao);
                  return yield* Effect.fail(
                    errors.CONFLITO({
                      message: "Esta notificação não tem ação",
                    }),
                  );
                }
                // O fim da requisição interrompe a espera e cancela a inscrição.
                yield* Effect.tryPromise({
                  try: (sinal) =>
                    eventosAoVivo.inscrever(
                      { eventoId: acaoRapida.eventoId },
                      { signal: sinal },
                    ),
                  catch: (erro) => {
                    if (!(erro instanceof ORPCError))
                      return new FalhaConfirmacaoPresenca({ causa: erro });
                    if (erro.code === "NAO_ENCONTRADO")
                      return errors.NAO_ENCONTRADO({ cause: erro });
                    if (erro.code === "CONFLITO")
                      return errors.CONFLITO({
                        message: erro.message,
                        cause: erro,
                      });
                    return erro;
                  },
                }).pipe(
                  Effect.timeoutOrElse({
                    duration: "30 seconds",
                    orElse: () =>
                      Effect.fail(
                        new PrazoConfirmacaoPresenca({ prazo: "30 seconds" }),
                      ),
                  }),
                );
                const atual = caixaDe(
                  context.empresaId,
                  context.usuarioId,
                ).itens.find((item) => item.id === input.notificacaoId);
                if (atual === undefined)
                  return yield* Effect.fail(errors.NAO_ENCONTRADO());
                return marcar(context, { ...atual, acaoRapida: null });
              }),
              { signal },
            ),
        ),
        preferencias: autenticada(rotas.preferencias).handler(({ context }) => {
          registrarLeitura(context, "preferencias");
          return apresentarPreferencias(
            caixaDe(context.empresaId, context.usuarioId).preferencias,
          );
        }),
        ajustarPreferencias: autenticada(rotas.ajustarPreferencias).handler(
          ({ context, input }) => {
            caixaDe(context.empresaId, context.usuarioId).preferencias =
              apresentarPreferencias(input);
            return apresentarPreferencias(input);
          },
        ),
        acompanhar: autenticada(rotas.acompanhar).handler(
          ({ context, input, errors, signal }) => {
            registrarLeitura(context, "acompanhar");
            const { ouvintes, itens } = caixaDe(
              context.empresaId,
              context.usuarioId,
            );
            // Cada notificação nova chega pelo ouvinte; não há intervalo. O
            // ouvinte e a escuta do fim da conexão vivem enquanto o fluxo vive.
            const avisos = Stream.callback<
              Notificacao,
              ReturnType<typeof errors.ENTRADA_INVALIDA>
            >((fila) =>
              Effect.gen(function* () {
                const ouvinte = (notificacao: Notificacao) => {
                  Queue.offerUnsafe(fila, apresentarAviso(notificacao));
                };
                yield* Effect.acquireRelease(
                  Effect.sync(() => {
                    ouvintes.add(ouvinte);
                  }),
                  () =>
                    Effect.sync(() => {
                      ouvintes.delete(ouvinte);
                    }),
                );
                if (signal !== undefined) {
                  const encerrar = () => {
                    Queue.endUnsafe(fila);
                  };
                  yield* Effect.acquireRelease(
                    Effect.sync(() => {
                      signal.addEventListener("abort", encerrar, {
                        once: true,
                      });
                      if (signal.aborted) encerrar();
                    }),
                    () =>
                      Effect.sync(() => {
                        signal.removeEventListener("abort", encerrar);
                      }),
                  );
                }
                const indice =
                  input.cursor === null
                    ? -1
                    : itens.findIndex((item) => item.id === input.cursor);
                if (input.cursor !== null && indice === -1)
                  return yield* Effect.fail(
                    errors.ENTRADA_INVALIDA({
                      message:
                        "Cursor de notificação inválido para esta sessão",
                    }),
                  );
                for (const item of itens.slice(indice + 1))
                  Queue.offerUnsafe(fila, apresentarAviso(item));
              }),
            );
            return streamToEventIterator(Stream.toReadableStream(avisos));
          },
        ),
      },
    }),
  );
};
