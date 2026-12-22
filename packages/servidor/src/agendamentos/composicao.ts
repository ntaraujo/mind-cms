import type {
  DespertarCoordenacao,
  AgendamentoDuravel,
  EventoDominio,
  TutorExpiracao,
  TarefaWebhook,
} from "@mind/contrato";
import { usuarioIdSchema } from "@mind/contrato";
import { Effect, Result, Cause } from "effect";
import { eq } from "drizzle-orm";

import { expurgarMarcador } from "../../modulos/privacidade/exclusao";
import { apagarConversaExpirada } from "../../modulos/tutor/repositorio";
import { criarServicoBanco } from "../banco/servico";
import { coordenacoes } from "../banco/schema";
import {
  publicarTarefas,
  esgotarPublicacoes,
  haPublicacaoPendente,
} from "../../modulos/integracoes/fila";
import {
  criarDespertador,
  confirmarCoordenacao,
  contextoCoordenacao,
  FalhaCoordenacao,
  type AgendaCoordenacao,
} from "./coordenacao";
import { criarPublicadorFila } from "../eventos/fila";
import {
  criarReceptorDesfechos,
  publicarEventosPosCommit,
} from "../eventos/publicador";
import { AgendaDuravel } from "./agenda";

interface AmbienteAgendaMind {
  readonly CONEXAO_BANCO: Hyperdrive;
  readonly FILA_EVENTOS: Pick<
    Queue<EventoDominio | TarefaWebhook>,
    "sendBatch" | "send"
  >;
  readonly AGENDA: AgendaCoordenacao;
}

export type AcaoAgendadaMind = DespertarCoordenacao | TutorExpiracao;

export class AgendaMind extends AgendaDuravel<
  AmbienteAgendaMind,
  AcaoAgendadaMind
> {
  protected override executar({
    acao,
    executarEm,
  }: AgendamentoDuravel<AcaoAgendadaMind>) {
    const { CONEXAO_BANCO, FILA_EVENTOS, AGENDA } = this.env;
    const publicador = criarPublicadorFila(FILA_EVENTOS);
    const sistema = usuarioIdSchema.parse("sistema");
    const receptor = criarReceptorDesfechos();
    const agendarLimite = (limiteEm: string) =>
      Effect.tryPromise({
        try: () => this.agendar({ acao, executarEm: limiteEm }),
        catch: (causa) => new FalhaCoordenacao({ causa }),
      }).pipe(Effect.timeout("5 seconds"));
    return Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* criarServicoBanco(
          CONEXAO_BANCO.connectionString,
          publicador,
          receptor.receber,
          criarDespertador(AGENDA),
        ).pipe(Effect.timeout("30 seconds"));
        switch (acao.tipo) {
          case "publicar": {
            const recuperados = yield* Effect.forEach(
              acao.referencias,
              (ref) =>
                banco
                  .recuperar(ref, executarEm)
                  .pipe(Effect.timeout("15 seconds"), Effect.result),
              { concurrency: 8 },
            );
            const publicacoes = yield* publicarEventosPosCommit(
              publicador,
              recuperados.flatMap((r) =>
                Result.isSuccess(r) &&
                r.success !== null &&
                r.success !== "em_curso"
                  ? [r.success]
                  : [],
              ),
              Date.parse(executarEm),
            );
            for (const item of publicacoes) receptor.receber(item);
            const falhas = recuperados.flatMap((r) =>
              Result.isFailure(r) ? [r.failure] : [],
            );
            if (falhas.length > 0)
              return yield* new FalhaCoordenacao({ causa: falhas });
            if (
              recuperados.some(
                (r) => Result.isSuccess(r) && r.success === "em_curso",
              ) ||
              publicacoes.some(
                (item) =>
                  item.estado !== "ja_aceita" && Result.isFailure(item.registro),
              )
            )
              yield* agendarLimite(
                new Date(Date.parse(executarEm) + 55_000).toISOString(),
              );
            return;
          }
          case "webhooks": {
            const ref = acao.referencia;
            const registro = yield* banco.executar(
              contextoCoordenacao(ref),
              (tx) => confirmarCoordenacao(tx, ref, executarEm),
            );
            if (registro === null) return;
            if (registro.empresaId === null || registro.eventoId === null)
              return yield* new FalhaCoordenacao({
                causa: new Error("Entrega sem referência"),
              });
            const { empresaId, eventoId } = registro;
            const limite = Date.parse(registro.limiteEm);
            const resultado = yield* publicarTarefas(
              banco,
              FILA_EVENTOS,
              empresaId,
              eventoId,
              "alarme",
            ).pipe(Effect.timeout("30 seconds"), Effect.result);
            const pendente = yield* banco.executar(
              { empresaId, usuarioId: null },
              (tx) =>
                Effect.gen(function* () {
                  const restante = yield* haPublicacaoPendente(tx, eventoId);
                  if (restante && Date.now() < limite) return true;
                  if (restante)
                    yield* esgotarPublicacoes(tx, eventoId, "alarme");
                  yield* tx.consultas
                    .update(coordenacoes)
                    .set({
                      estado: restante
                        ? "prazo"
                        : Result.isSuccess(resultado)
                          ? "concluida"
                          : Cause.isTimeoutError(resultado.failure)
                            ? "prazo"
                            : "falhou",
                    })
                    .where(eq(coordenacoes.geracao, ref.geracao));
                  return false;
                }),
            );
            if (Result.isFailure(resultado))
              console.error("FalhaDespertarEntrega", { eventoId });
            if (pendente)
              yield* agendarLimite(new Date(limite).toISOString());
            return;
          }
          case "executar": {
            const ref = acao.referencia;
            if (ref.empresaId === null)
              return yield* new FalhaCoordenacao({
                causa: new Error("Agendamento de domínio sem empresa"),
              });
            const resultado = yield* banco.executar(
              { empresaId: ref.empresaId, usuarioId: sistema },
              (tx) =>
                Effect.gen(function* () {
                  const registro = yield* confirmarCoordenacao(
                    tx,
                    ref,
                    executarEm,
                  );
                  if (registro === null) return;
                  const tarefa = registro.acao;
                  if (tarefa === null)
                    return yield* new FalhaCoordenacao({
                      causa: new Error("Intenção ausente"),
                    });
                  const restante = Math.min(
                    30_000,
                    Date.parse(registro.limiteEm) - Date.now(),
                  );
                  const execucao = yield* (
                    restante <= 0
                      ? Effect.fail(new Cause.TimeoutError())
                      : tx.transacaoAninhada((filho) =>
                          Effect.gen(function* () {
                            if (tarefa.tipo === "tutor.expirar") {
                              yield* apagarConversaExpirada(filho, {
                                ...tarefa,
                                expiraEm: executarEm,
                              });
                            } else {
                              yield* expurgarMarcador(
                                filho,
                                tarefa,
                                executarEm,
                              );
                            }
                          }).pipe(Effect.timeout(restante)),
                        )
                  ).pipe(Effect.result);
                  yield* tx.consultas
                    .update(coordenacoes)
                    .set({
                      estado: Result.isSuccess(execucao)
                        ? "concluida"
                        : Cause.isTimeoutError(execucao.failure)
                          ? "prazo"
                          : "falhou",
                      acao: null,
                      usuarioId: null,
                      conversaId: null,
                    })
                    .where(eq(coordenacoes.geracao, ref.geracao));
                  return execucao;
                }),
            );
            if (resultado !== undefined && Result.isFailure(resultado))
              console.error("FalhaExecucaoAgenda", { geracao: ref.geracao });
            return;
          }
          case "tutor.expirar":
            yield* banco.executar(
              { empresaId: acao.empresaId, usuarioId: sistema },
              (tx) =>
                apagarConversaExpirada(tx, {
                  empresaId: acao.empresaId,
                  usuarioId: acao.usuarioId,
                  conversaId: acao.conversaId,
                  expiraEm: executarEm,
                }),
            );
        }
      }),
    ).pipe(Effect.ensuring(Effect.sync(receptor.decidir)));
  }
}
