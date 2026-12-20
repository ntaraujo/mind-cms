import { type EventoDominio, type EventoDominioId } from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { decidirRecomendacao, type DadosRecomendacao } from "./decisao";
import {
  bloquearPrioridade,
  gravarSinal,
  lerPerfil,
  lerRegras,
  lerSinais,
  registrarPrioridade,
  type AlvoRecomendacao,
} from "./repositorio";

export type FatoRecomendacao = Extract<
  EventoDominio,
  {
    tipo:
      | "matricula.criada"
      | "aula.concluida"
      | "curso.concluido"
      | "trilha.concluida"
      | "evento.agendado"
      | "sinal.recebido"
      | "configuracao.alterada";
  }
>;

export interface PortasConsumoRecomendacao {
  readonly receber: (
    tx: TransacaoComContexto,
    fato: FatoRecomendacao,
    alvo: AlvoRecomendacao,
  ) => Effect.Effect<boolean, Error>;
  readonly associarSaida: (
    tx: TransacaoComContexto,
    fato: FatoRecomendacao,
    alvo: AlvoRecomendacao,
    saida: EventoDominioId,
  ) => Effect.Effect<void, Error>;
  readonly lerFontes: (
    fato: FatoRecomendacao,
    alvo: AlvoRecomendacao,
  ) => Effect.Effect<
    Pick<
      DadosRecomendacao,
      "cursos" | "obrigatorios" | "prioridades" | "iniciados" | "concluidos"
    >,
    Error
  >;
}

export const consumirRecomendacaoPorAluno = (
  tx: TransacaoComContexto,
  fato: FatoRecomendacao,
  alvo: AlvoRecomendacao,
  portas: PortasConsumoRecomendacao,
) =>
  Effect.gen(function* () {
    if (!(yield* portas.receber(tx, fato, alvo))) return;
    yield* bloquearPrioridade(tx, alvo, new Date().toISOString());
    const agora = new Date().toISOString();
    if (fato.tipo === "sinal.recebido") yield* gravarSinal(tx, fato);
    const [fontes, perfil, regras, sinais] = yield* Effect.all([
      portas.lerFontes(fato, alvo),
      lerPerfil(tx, alvo),
      lerRegras(tx, alvo.empresaId),
      lerSinais(tx, alvo),
    ]).pipe(Effect.timeout("10 seconds"));
    const decisao = decidirRecomendacao({
      ...fontes,
      perfil,
      regras,
      sinais,
      agora,
    });
    const saida = yield* registrarPrioridade(
      tx,
      alvo,
      decisao.prioridade,
      agora,
    );
    if (saida !== null) yield* portas.associarSaida(tx, fato, alvo, saida.id);
  });
