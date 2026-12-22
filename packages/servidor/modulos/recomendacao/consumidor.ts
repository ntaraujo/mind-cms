import { type EventoDominio } from "@mind/contrato";
import { Cause, Effect } from "effect";

import {
  FalhaBloqueioBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { decidirRecomendacao, type DadosRecomendacao } from "@mind/contrato";
import { FalhaDependenciaRecomendacao, PrazoRecomendacao } from "./erros";
import { associarSaidaRecomendacao, receberRecomendacao } from "./recebimentos";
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
  readonly auditarLeitura: Effect.Effect<void, Error>;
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
    const recebimento = yield* receberRecomendacao(tx, fato, alvo);
    if (recebimento.estado === "reentregue") return recebimento;
    yield* portas.auditarLeitura;
    const anterior = yield* bloquearPrioridade(
      tx,
      alvo,
      new Date().toISOString(),
    );
    const agora = new Date().toISOString();
    if (fato.tipo === "sinal.recebido") yield* gravarSinal(tx, fato);
    const fontes = yield* portas.lerFontes(fato, alvo).pipe(
      Effect.mapError((causa) =>
        causa instanceof FalhaBloqueioBanco
          ? causa
          : new FalhaDependenciaRecomendacao({ etapa: "fontes", causa }),
      ),
      Effect.timeout("10 seconds"),
      Effect.catchIf(Cause.isTimeoutError, (causa) =>
        Effect.fail(new PrazoRecomendacao({ etapa: "fontes", causa })),
      ),
    );
    const [perfil, regras, sinais] = yield* Effect.all([
      lerPerfil(tx, alvo),
      lerRegras(tx, alvo.empresaId),
      lerSinais(tx, alvo),
    ]);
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
      anterior,
      decisao.prioridade,
      agora,
    );
    if (saida !== null)
      yield* associarSaidaRecomendacao(tx, fato, alvo, saida.id);
    return {
      estado: "processado",
      saidaId: saida === null ? null : saida.id,
    } as const;
  });
