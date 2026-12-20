import {
  decidirRecomendacao,
  regrasDemonstracaoRecomendacao,
  type AtribuicoesEfetivasDoAluno,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type JornadaElegivelParaRecomendacao,
  type ProgressoCurso,
  type PerfilAluno,
  type RecomendacaoCalculada,
  type SinalRegistrado,
  type UsuarioId,
} from "@mind/contrato";

import type { SaidaEventos } from "./saida";

interface Entrada {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  readonly jornadas: readonly JornadaElegivelParaRecomendacao[];
  readonly atribuicoes: AtribuicoesEfetivasDoAluno;
  readonly perfil: PerfilAluno | null;
  readonly progresso: readonly ProgressoCurso[];
  readonly agora: Date;
}

/** Mesma regra e mesmas formas do servidor; sem leitura da tabela dos vizinhos. */
export const criarMockRecomendacao = (saida: SaidaEventos) => {
  type EventoSinal = Extract<EventoDominio, { tipo: "sinal.recebido" }>;
  const sinais = new Map<EventoDominioId, EventoSinal>();
  const prioridades = new Map<string, RecomendacaoCalculada>();
  const observar = (evento: EventoDominio) => {
    if (evento.tipo !== "sinal.recebido" || sinais.has(evento.id)) return;
    sinais.set(evento.id, evento);
  };
  for (const evento of saida.eventos) observar(evento);
  const parar = saida.ouvir(observar);

  return {
    parar,
    decidir: ({
      empresaId,
      usuarioId,
      jornadas,
      atribuicoes,
      perfil,
      progresso,
      agora,
    }: Entrada) => {
      const concluidos = new Set(
        progresso
          .filter(
            ({ aulasConcluidas, totalAulas }) => aulasConcluidas === totalAulas,
          )
          .map(({ cursoId }) => cursoId),
      );
      const iniciados = new Set(
        progresso
          .filter(({ ultimaAtividadeEm }) => ultimaAtividadeEm !== null)
          .map(({ cursoId }) => cursoId),
      );
      const entradas: SinalRegistrado[] = [];
      for (const evento of sinais.values()) {
        if (
          evento.empresa === empresaId &&
          evento.payload.usuarioId === usuarioId
        ) {
          entradas.push(evento);
        }
      }
      return decidirRecomendacao({
        jornadas,
        atribuicoes,
        perfil,
        concluidos,
        iniciados,
        agora: agora.toISOString(),
        sinais: entradas,
        regras: regrasDemonstracaoRecomendacao,
      });
    },
    registrar: (
      empresaId: EmpresaId,
      usuarioId: UsuarioId,
      agora: Date,
      prioridade: RecomendacaoCalculada | null,
    ) => {
      const identidade = JSON.stringify([empresaId, usuarioId]);
      const anterior = prioridades.get(identidade);
      if (prioridade === null) {
        prioridades.delete(identidade);
      } else if (JSON.stringify(prioridade) !== JSON.stringify(anterior)) {
        prioridades.set(identidade, prioridade);
        saida.registrar(empresaId, agora, {
          tipo: "prioridade.definida",
          payload: {
            usuarioId,
            cursoId: prioridade.cursoId,
            jornadaId: prioridade.jornadaId,
            textoVisivel: prioridade.origem.textoVisivel,
          },
        });
      }
    },
  };
};
