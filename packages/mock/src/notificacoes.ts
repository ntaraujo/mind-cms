import {
  contrato,
  notificacaoIdSchema,
  type ContextoAutenticado,
  type EventoAoVivoId,
  type EventoDominio,
  type EventoDominioId,
  type Notificacao,
  type PreferenciasNotificacao,
  type UsuarioId,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import { acaoDoAplique, type Catalogo } from "./dados/catalogo";
import type { UsuarioMock } from "./dados/contas";
import type { MockEventosAoVivo } from "./eventos-ao-vivo";
import type { SaidaEventos } from "./saida";

const DIA_MS = 24 * 60 * 60 * 1000;
/** Lembrete de aula concluída há mais tempo que isso já não faz sentido. */
const JANELA_LEMBRETE_MS = 10 * DIA_MS;
/** O que chegou antes disso, na partida, já aparece como lido. */
const JANELA_NAO_LIDA_MS = DIA_MS;

/** Camada padrão: todo tipo ligado até o aluno mudar. */
const PREFERENCIAS_PADRAO: PreferenciasNotificacao = {
  evento: true,
  lembrete_reflexao: true,
};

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
  readonly processados: Set<EventoDominioId>;
  readonly ouvintes: Set<(notificacao: Notificacao) => void>;
}

/**
 * Notificações em memória. Consome os eventos da saída (agenda, inscrição
 * e aula concluída), uma vez por id, e entrega cada notificação nova a quem
 * está acompanhando, sem consulta periódica.
 */
export const criarMockNotificacoes = (
  { autenticada }: Definidores,
  dependencias: {
    readonly saida: SaidaEventos;
    readonly catalogo: Catalogo;
    readonly usuarios: readonly UsuarioMock[];
    readonly eventosAoVivo: MockEventosAoVivo;
  },
) => {
  const { saida, catalogo, usuarios, eventosAoVivo } = dependencias;
  const caixas = new Map<UsuarioId, CaixaDoAluno>();
  let sequencia = 0;

  const caixaDe = (usuarioId: UsuarioId) => {
    const existente = caixas.get(usuarioId);
    if (existente !== undefined) return existente;
    const nova: CaixaDoAluno = {
      itens: [],
      preferencias: PREFERENCIAS_PADRAO,
      processados: new Set(),
      ouvintes: new Set(),
    };
    caixas.set(usuarioId, nova);
    return nova;
  };

  const entregar = (
    evento: EventoDominio,
    usuarioId: UsuarioId,
    dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
    agora: Date,
  ) => {
    const caixa = caixaDe(usuarioId);
    if (caixa.processados.has(evento.id)) return;
    caixa.processados.add(evento.id);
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
    saida.registrar(evento.empresa, agora, {
      tipo: "notificacao.enviada",
      payload: { notificacaoId: notificacao.id, usuarioId, tipo: dados.tipo },
    });
    for (const ouvinte of caixa.ouvintes) ouvinte(notificacao);
  };

  /** A ação rápida some quando a presença já está confirmada. */
  const retirarAcao = (usuarioId: UsuarioId, eventoId: EventoAoVivoId) => {
    const caixa = caixaDe(usuarioId);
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
    const agora = new Date();
    switch (evento.tipo) {
      case "evento.agendado": {
        const resumo = evento.payload;
        const fim =
          Date.parse(resumo.inicio) + resumo.duracaoMinutos * 60 * 1000;
        if (fim <= agora.getTime()) return;
        for (const usuario of usuarios) {
          if (
            usuario.empresaId !== evento.empresa ||
            !usuario.papeis.includes("aluno")
          ) {
            continue;
          }
          const inscrito = eventosAoVivo.inscrito(
            {
              usuarioId: usuario.id,
              empresaId: usuario.empresaId,
              papeis: usuario.papeis,
            },
            resumo.id,
          );
          entregar(
            evento,
            usuario.id,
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
        retirarAcao(usuarioId, eventoId);
        const resumo = eventosAoVivo.resumo(eventoId);
        if (resumo === undefined) {
          throw new Error(`Inscrição em evento fora da agenda: ${eventoId}`);
        }
        entregar(
          evento,
          usuarioId,
          {
            tipo: "evento",
            titulo: "Presença confirmada",
            texto: `Seu ingresso para «${resumo.titulo}» está pronto.`,
            destino: { tipo: "evento", eventoId },
            acaoRapida: null,
          },
          agora,
        );
        return;
      }
      case "aula.concluida": {
        const { usuarioId, aulaId, cursoId } = evento.payload;
        if (
          agora.getTime() - Date.parse(evento.ocorridoEm) >
          JANELA_LEMBRETE_MS
        ) {
          return;
        }
        const aula = catalogo.aulas.get(aulaId);
        if (aula === undefined) {
          throw new Error(`Aula concluída fora do catálogo: ${aulaId}`);
        }
        const acao = acaoDoAplique(aula);
        if (acao === null) return;
        // Um lembrete por curso: o mais novo substitui o anterior.
        const caixa = caixaDe(usuarioId);
        const anterior = caixa.itens.findIndex(
          (item) =>
            item.tipo === "lembrete_reflexao" &&
            item.destino.tipo === "aula" &&
            catalogo.aulas.get(item.destino.aulaId)?.cursoId === cursoId,
        );
        if (anterior !== -1) caixa.itens.splice(anterior, 1);
        entregar(
          evento,
          usuarioId,
          {
            tipo: "lembrete_reflexao",
            titulo: `Conseguiu aplicar? «${aula.resumo.titulo}»`,
            texto: acao,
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
    const itens = [...caixaDe(contexto.usuarioId).itens].sort((a, b) =>
      b.criadaEm.localeCompare(a.criadaEm),
    );
    return {
      naoLidas: itens.filter((item) => item.lidaEm === null).length,
      itens,
    };
  };

  const marcar = (contexto: ContextoAutenticado, notificacao: Notificacao) => {
    const caixa = caixaDe(contexto.usuarioId);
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
    caixa: autenticada(rotas.caixa).handler(({ context }) =>
      caixaVisivel(context),
    ),
    marcarLida: autenticada(rotas.marcarLida).handler(
      ({ context, input, errors }) => {
        const notificacao = caixaDe(context.usuarioId).itens.find(
          (item) => item.id === input.notificacaoId,
        );
        if (notificacao === undefined) throw errors.NAO_ENCONTRADO();
        return marcar(context, notificacao);
      },
    ),
    marcarTodasLidas: autenticada(rotas.marcarTodasLidas).handler(
      ({ context }) => {
        for (const item of [...caixaDe(context.usuarioId).itens]) {
          marcar(context, item);
        }
        return caixaVisivel(context);
      },
    ),
    acaoRapida: autenticada(rotas.acaoRapida).handler(
      ({ context, input, errors }) => {
        const notificacao = caixaDe(context.usuarioId).itens.find(
          (item) => item.id === input.notificacaoId,
        );
        if (notificacao === undefined) throw errors.NAO_ENCONTRADO();
        const { acaoRapida } = notificacao;
        if (acaoRapida === null) {
          throw errors.CONFLITO({ message: "Esta notificação não tem ação" });
        }
        const resultado = eventosAoVivo.confirmarPresenca(
          context,
          acaoRapida.eventoId,
          new Date(),
        );
        if (resultado === "nao_encontrado") throw errors.NAO_ENCONTRADO();
        if (resultado === "encerrado") {
          throw errors.CONFLITO({ message: "Este encontro já terminou" });
        }
        const atual = caixaDe(context.usuarioId).itens.find(
          (item) => item.id === input.notificacaoId,
        );
        if (atual === undefined) throw errors.NAO_ENCONTRADO();
        return marcar(context, { ...atual, acaoRapida: null });
      },
    ),
    preferencias: autenticada(rotas.preferencias).handler(
      ({ context }) => caixaDe(context.usuarioId).preferencias,
    ),
    ajustarPreferencias: autenticada(rotas.ajustarPreferencias).handler(
      ({ context, input }) => {
        caixaDe(context.usuarioId).preferencias = input;
        return input;
      },
    ),
    acompanhar: autenticada(rotas.acompanhar).handler(async function* ({
      context,
      signal,
    }) {
      const fila: Notificacao[] = [];
      let acordar: (() => void) | null = null;
      const ouvinte = (notificacao: Notificacao) => {
        fila.push(notificacao);
        if (acordar !== null) acordar();
      };
      const { ouvintes } = caixaDe(context.usuarioId);
      ouvintes.add(ouvinte);
      try {
        while (signal === undefined || !signal.aborted) {
          const proxima = fila.shift();
          if (proxima !== undefined) {
            yield proxima;
            continue;
          }
          // Espera o próximo aviso ou o fim da conexão; não há intervalo.
          await new Promise<void>((resolver) => {
            acordar = resolver;
            if (signal !== undefined) {
              signal.addEventListener("abort", () => resolver(), {
                once: true,
              });
            }
          });
          acordar = null;
        }
      } finally {
        ouvintes.delete(ouvinte);
      }
    }),
  };
};
