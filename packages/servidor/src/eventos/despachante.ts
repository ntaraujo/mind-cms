import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { ehFatoNotificacao } from "../../modulos/notificacoes/consumidor";
import type { TransacaoComContexto } from "../banco/servico";
import type { ExecutarComoServico } from "./consumidor";

type AutorizacaoTentativa = Parameters<Parameters<ExecutarComoServico>[1]>[0];

type ConsumidorServico = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
  autorizacao: AutorizacaoTentativa,
) => Effect.Effect<void, Error>;

export const criarDespachanteServicos =
  (consumidores: {
    readonly progresso: ConsumidorServico;
    readonly recomendacao: ConsumidorServico;
    readonly notificacoes: ConsumidorServico;
    readonly tutor: ConsumidorServico;
  }) =>
  (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
    executarComoServico: ExecutarComoServico,
  ) =>
    Effect.gen(function* () {
      if (evento.tipo === "presenca.registrada") {
        yield* executarComoServico("progresso", (autorizacao) =>
          consumidores.progresso(transacao, evento, autorizacao),
        );
      }
      if (
        evento.tipo === "matricula.criada" ||
        evento.tipo === "aula.concluida" ||
        evento.tipo === "curso.concluido" ||
        evento.tipo === "trilha.concluida" ||
        evento.tipo === "evento.agendado" ||
        evento.tipo === "sinal.recebido" ||
        evento.tipo === "configuracao.alterada"
      ) {
        yield* executarComoServico("recomendacao", (autorizacao) =>
          consumidores.recomendacao(transacao, evento, autorizacao),
        );
      }
      if (ehFatoNotificacao(evento)) {
        yield* executarComoServico("notificacoes", (autorizacao) =>
          consumidores.notificacoes(transacao, evento, autorizacao),
        );
      }
      if (
        evento.tipo === "aula.publicada" ||
        evento.tipo === "documento_apoio.publicado"
      ) {
        yield* executarComoServico("tutor", (autorizacao) =>
          consumidores.tutor(transacao, evento, autorizacao),
        );
      }
    });
