import { ORPCError } from "@orpc/server";

import {
  contrato,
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
  type LeiturasNotificacoes,
  type InscricaoPush,
  type Notificacao,
  type NotificacaoId,
  type PreferenciasNotificacao,
  type UsuarioId,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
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

/** Leituras mínimas, posteriores ao commit, sem uma sessão de aluno. */
export interface PortasNotificacoesMock extends LeiturasNotificacoes {
  readonly saida: Pick<SaidaEventos, "eventos" | "ouvir" | "registrar">;
  readonly eventosAoVivo: Pick<ClienteContrato["eventosAoVivo"], "inscrever">;
}

/**
 * Notificações em memória. Consome os eventos da saída (agenda, inscrição
 * e aula concluída) uma vez por id, antes de qualquer efeito, e entrega cada
 * notificação nova a quem está acompanhando, sem consulta periódica. As
 * inscrições que usa são projeções dos próprios eventos; a ação
 * rápida confirma presença pela rota pública de Eventos ao vivo.
 */
export const criarMockNotificacoes = (
  { autenticada }: Definidores,
  {
    saida,
    alunosDaEmpresa,
    lembreteDaAula,
    eventosAoVivo,
  }: PortasNotificacoesMock,
) => {
  const caixas = new Map<string, CaixaDoAluno>();
  const processados = new Set<EventoDominioId>();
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

  const entregar = (
    evento: EventoDaEmpresa,
    usuarioId: UsuarioId,
    dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
    agora: Date,
  ) => {
    const caixa = caixaDe(evento.empresa, usuarioId);
    if (!caixa.preferencias[dados.tipo]) return;
    sequencia += 1;
    const criadaEm = new Date(evento.ocorridoEm);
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
    saida.registrar(evento.empresa, agora, {
      tipo: "notificacao.enviada",
      payload: { notificacaoId: notificacao.id, usuarioId, tipo: dados.tipo },
    });
    for (const ouvinte of caixa.ouvintes) ouvinte(notificacao);
  };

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

  const consumir = (evento: EventoDominio) => {
    // Idempotente pelo id: o mesmo evento entregue de novo não faz nada.
    if (
      (evento.tipo !== "evento.agendado" &&
        evento.tipo !== "inscricao.confirmada" &&
        evento.tipo !== "aula.concluida" &&
        evento.tipo !== "prioridade.definida" &&
        evento.tipo !== "privacidade.exclusao_solicitada") ||
      processados.has(evento.id)
    ) {
      return;
    }
    processados.add(evento.id);
    const agora = new Date();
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
      case "privacidade.exclusao_solicitada": {
        const { usuarioId } = evento.payload;
        caixas.delete(JSON.stringify([evento.empresa, usuarioId]));
        for (const [id, registro] of inscricoes) {
          if (
            registro.empresaId === evento.empresa &&
            registro.usuarioId === usuarioId
          ) {
            inscricoes.delete(id);
          }
        }
        return;
      }
      case "evento.agendado": {
        const resumo = evento.payload;
        if (terminou(resumo, agora)) return;
        for (const usuarioId of alunosDaEmpresa(evento.empresa)) {
          const inscrito = inscricoes.has(
            inscricao(evento.empresa, usuarioId, resumo.id),
          );
          entregar(
            evento,
            usuarioId,
            {
              tipo: "evento",
              titulo: `Novo encontro: ${resumo.titulo}`,
              texto: `${dataDoEncontro.format(new Date(resumo.inicio))} · ${resumo.local}.`,
              destino: { tipo: "evento", eventoId: resumo.id },
              acaoRapida: inscrito
                ? null
                : { tipo: "confirmar_presenca", eventoId: resumo.id },
            },
            agora,
          );
        }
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
        const lembrete = lembreteDaAula(aulaId);
        if (lembrete === null) return;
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
      default:
        return;
    }
  };

  for (const evento of saida.eventos) consumir(evento);
  saida.ouvir(consumir);

  const caixaVisivel = (contexto: ContextoAutenticado) => {
    const historico = caixaDe(contexto.empresaId, contexto.usuarioId).itens;
    const ultimo = historico.at(-1);
    const itens = [...historico].sort((a, b) =>
      b.criadaEm.localeCompare(a.criadaEm),
    );
    return {
      naoLidas: itens.filter((item) => item.lidaEm === null).length,
      itens,
      cursor: ultimo === undefined ? null : ultimo.id,
    };
  };

  const marcar = (contexto: ContextoAutenticado, notificacao: Notificacao) => {
    const caixa = caixaDe(contexto.empresaId, contexto.usuarioId);
    const indice = caixa.itens.findIndex((item) => item.id === notificacao.id);
    const atualizada: Notificacao =
      notificacao.lidaEm === null
        ? { ...notificacao, lidaEm: new Date().toISOString() }
        : notificacao;
    caixa.itens[indice] = atualizada;
    return atualizada;
  };

  const rotas = contrato.notificacoes;
  return {
    registrarAparelho: autenticada(rotas.registrarAparelho).handler(
      ({ context, input }) => {
        const aparelhos = caixaDe(
          context.empresaId,
          context.usuarioId,
        ).aparelhos;
        const existente = aparelhos.get(input.endpoint);
        if (existente !== undefined) {
          aparelhos.set(input.endpoint, { id: existente.id, inscricao: input });
          return { aparelhoId: existente.id };
        }
        const id = aparelhoNotificacaoIdSchema.parse(crypto.randomUUID());
        aparelhos.set(input.endpoint, { id, inscricao: input });
        return { aparelhoId: id };
      },
    ),
    caixa: autenticada(rotas.caixa).handler(({ context }) =>
      caixaVisivel(context),
    ),
    marcarLida: autenticada(rotas.marcarLida).handler(
      ({ context, input, errors }) => {
        const notificacao = caixaDe(
          context.empresaId,
          context.usuarioId,
        ).itens.find((item) => item.id === input.notificacaoId);
        if (notificacao === undefined) throw errors.NAO_ENCONTRADO();
        return marcar(context, notificacao);
      },
    ),
    marcarTodasLidas: autenticada(rotas.marcarTodasLidas).handler(
      ({ context }) => {
        for (const item of [
          ...caixaDe(context.empresaId, context.usuarioId).itens,
        ]) {
          marcar(context, item);
        }
        return caixaVisivel(context);
      },
    ),
    acaoRapida: autenticada(rotas.acaoRapida).handler(
      async ({ context, input, errors, signal }) => {
        const notificacao = caixaDe(
          context.empresaId,
          context.usuarioId,
        ).itens.find((item) => item.id === input.notificacaoId);
        if (notificacao === undefined) throw errors.NAO_ENCONTRADO();
        const { acaoRapida } = notificacao;
        if (acaoRapida === null) {
          if (
            caixaDe(context.empresaId, context.usuarioId).acoesOriginais.has(
              notificacao.id,
            )
          )
            return marcar(context, notificacao);
          throw errors.CONFLITO({ message: "Esta notificação não tem ação" });
        }
        const controle = new AbortController();
        const cancelar = () => controle.abort(signal?.reason);
        signal?.addEventListener("abort", cancelar, { once: true });
        if (signal?.aborted === true) cancelar();
        const prazo = new Error("Prazo da confirmação de presença excedido");
        let temporizador: ReturnType<typeof setTimeout> | null = null;
        try {
          await Promise.race([
            eventosAoVivo.inscrever(
              { eventoId: acaoRapida.eventoId },
              { signal: controle.signal },
            ),
            new Promise<never>((_, rejeitar) => {
              temporizador = setTimeout(() => {
                rejeitar(prazo);
                controle.abort(prazo);
              }, 30_000);
            }),
          ]);
        } catch (erro) {
          if (erro instanceof ORPCError && erro.code === "NAO_ENCONTRADO") {
            throw errors.NAO_ENCONTRADO({ cause: erro });
          }
          if (erro instanceof ORPCError && erro.code === "CONFLITO") {
            throw errors.CONFLITO({ message: erro.message, cause: erro });
          }
          throw erro;
        } finally {
          signal?.removeEventListener("abort", cancelar);
          if (temporizador !== null) clearTimeout(temporizador);
        }
        const atual = caixaDe(context.empresaId, context.usuarioId).itens.find(
          (item) => item.id === input.notificacaoId,
        );
        if (atual === undefined) throw errors.NAO_ENCONTRADO();
        return marcar(context, { ...atual, acaoRapida: null });
      },
    ),
    preferencias: autenticada(rotas.preferencias).handler(
      ({ context }) =>
        caixaDe(context.empresaId, context.usuarioId).preferencias,
    ),
    ajustarPreferencias: autenticada(rotas.ajustarPreferencias).handler(
      ({ context, input }) => {
        caixaDe(context.empresaId, context.usuarioId).preferencias = input;
        return input;
      },
    ),
    acompanhar: autenticada(rotas.acompanhar).handler(async function* ({
      context,
      input,
      errors,
      signal,
    }) {
      const fila: Notificacao[] = [];
      let acordar: (() => void) | null = null;
      const ouvinte = (notificacao: Notificacao) => {
        fila.push(notificacao);
        if (acordar !== null) acordar();
      };
      const { ouvintes, itens } = caixaDe(context.empresaId, context.usuarioId);
      ouvintes.add(ouvinte);
      try {
        const indice =
          input.cursor === null
            ? -1
            : itens.findIndex((item) => item.id === input.cursor);
        if (input.cursor !== null && indice === -1)
          throw errors.ENTRADA_INVALIDA({
            message: "Cursor de notificação inválido para esta sessão",
          });
        fila.push(...itens.slice(indice + 1));
        while (signal === undefined || !signal.aborted) {
          const proxima = fila.shift();
          if (proxima !== undefined) {
            yield proxima;
            continue;
          }
          // Espera o próximo aviso ou o fim da conexão; não há intervalo.
          await new Promise<void>((resolver) => {
            function encerrarEspera() {
              signal?.removeEventListener("abort", encerrarEspera);
              resolver();
            }
            acordar = encerrarEspera;
            signal?.addEventListener("abort", encerrarEspera, { once: true });
          });
          acordar = null;
        }
      } finally {
        ouvintes.delete(ouvinte);
      }
    }),
  };
};
