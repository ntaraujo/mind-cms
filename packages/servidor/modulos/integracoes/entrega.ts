import { entregaWebhookSchema, type TarefaWebhook } from "@mind/contrato";
import { and, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { Cause, Clock, Data, Effect, Exit, Ref, Result } from "effect";
import type {
  BancoComContexto,
  ErroBanco,
  FalhaTransacaoAmbiente,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { FalhaPublicacaoEventos } from "../../src/eventos/publicador";
import { maxRetriesFilaEventos } from "../../src/eventos/configuracao";
import { destinosWebhook, entregasWebhook, tentativasWebhook } from "./schema";
import { transicionarEntrega } from "./maquina";
import type {
  ProtecaoWebhookIndisponivel,
  SegredoWebhookInvalido,
} from "./segredo";
import type { EnvelopeSegredoWebhook, VinculoSegredoWebhook } from "./segredo";
import type {
  FalhaAssinaturaWebhook,
  FalhaLiberacaoRespostaWebhook,
  FalhaTransporteWebhook,
} from "./transporte";

export type RequisicaoWebhook = VinculoSegredoWebhook & {
  readonly segredoProtegido: EnvelopeSegredoWebhook;
  readonly corpo: string;
  readonly enviarAte: number;
  readonly eventoId: typeof entregasWebhook.$inferSelect.eventoId;
};
export type EnviarWebhook = (entrada: RequisicaoWebhook) => Effect.Effect<
  {
    readonly codigoResposta: number;
    readonly liberar: Effect.Effect<void, FalhaLiberacaoRespostaWebhook>;
  },
  | ProtecaoWebhookIndisponivel
  | SegredoWebhookInvalido
  | FalhaAssinaturaWebhook
  | FalhaTransporteWebhook
>;
type ResultadoTentativa = Exclude<
  typeof tentativasWebhook.$inferInsert.resultado,
  null | undefined
>;
const estadosAceitamEntrega =
  entregaWebhookSchema.shape.situacao.options.filter(
    (situacao) =>
      transicionarEntrega(situacao, { type: "entregar" }) === "entregue",
  );

const prazoEnvioMs = 15_000;
const prazoTentativaMs = 30_000;

export class TentativaWebhookAtiva extends Data.TaggedError(
  "TentativaWebhookAtiva",
)<{ readonly expiraEm: string }> {}

class PrazoEnvioWebhook extends Data.TaggedError("PrazoEnvioWebhook")<{
  readonly enviarAte: number;
}> {}

export class TentativaWebhookRepetida extends Error {
  constructor(
    readonly numero: number,
    readonly numeroAtual: number,
    readonly situacao: typeof entregasWebhook.$inferSelect.situacao,
    readonly motivo:
      "sem_registro" | "em_andamento" | "encerrada" | "concluida",
    readonly resultado: ResultadoTentativa | null,
  ) {
    super("Tentativa de webhook já registrada");
  }
}

const iniciarTentativa = (
  tx: TransacaoComContexto,
  tarefa: TarefaWebhook,
  numero: number,
) =>
  Effect.gen(function* () {
    const { consultas } = tx;
    const [atual] = yield* consultas
      .select({
        situacao: entregasWebhook.situacao,
        tentativas: entregasWebhook.tentativas,
        inicio: entregasWebhook.ultimaTentativaEm,
      })
      .from(entregasWebhook)
      .where(eq(entregasWebhook.id, tarefa.entregaId))
      .for("update");
    if (atual === undefined)
      return yield* Effect.fail(new Error("Entrega de webhook não encontrada"));
    const situacao = transicionarEntrega(atual.situacao, { type: "iniciar" });
    if (situacao === null) return null;
    const inicio = yield* Clock.currentTimeMillis;
    const agora = new Date(inicio).toISOString();
    if (atual.situacao === "tentando") {
      if (atual.inicio === null)
        return yield* Effect.fail(new Error("Tentativa sem início registrado"));
      const expira = Date.parse(atual.inicio) + prazoTentativaMs;
      if (inicio < expira)
        return yield* new TentativaWebhookAtiva({
          expiraEm: new Date(expira).toISOString(),
        });
    }
    if (numero <= atual.tentativas) {
      const [tentativa] = yield* consultas
        .select({ resultado: tentativasWebhook.resultado })
        .from(tentativasWebhook)
        .where(
          and(
            eq(tentativasWebhook.entregaId, tarefa.entregaId),
            eq(tentativasWebhook.numero, numero),
          ),
        );
      if (tentativa === undefined)
        return yield* Effect.fail(
          new TentativaWebhookRepetida(
            numero,
            atual.tentativas,
            atual.situacao,
            "sem_registro",
            null,
          ),
        );
      return yield* Effect.fail(
        new TentativaWebhookRepetida(
          numero,
          atual.tentativas,
          atual.situacao,
          tentativa.resultado === null
            ? "em_andamento"
            : tentativa.resultado === "encerrada_por_nova_tentativa" ||
                tentativa.resultado === "encerrada_por_entrega" ||
                tentativa.resultado === "esgotada"
              ? "encerrada"
              : "concluida",
          tentativa.resultado,
        ),
      );
    }
    const [gravada] = yield* consultas
      .update(entregasWebhook)
      .set({
        situacao,
        tentativas: numero,
        ultimaTentativaEm: agora,
        codigoResposta: null,
      })
      .where(
        and(
          eq(entregasWebhook.id, tarefa.entregaId),
          lt(entregasWebhook.tentativas, numero),
          eq(entregasWebhook.situacao, atual.situacao),
        ),
      )
      .returning({
        id: entregasWebhook.id,
        corpo: entregasWebhook.corpo,
        eventoId: entregasWebhook.eventoId,
        destinoId: entregasWebhook.destinoId,
      });
    if (gravada === undefined)
      return yield* Effect.fail(
        new Error("A tentativa de webhook concorreu com outra execução"),
      );
    yield* consultas
      .update(tentativasWebhook)
      .set({ resultado: "encerrada_por_nova_tentativa", finalizadaEm: agora })
      .where(
        and(
          eq(tentativasWebhook.entregaId, tarefa.entregaId),
          lt(tentativasWebhook.numero, numero),
          isNull(tentativasWebhook.finalizadaEm),
        ),
      );
    const [destino] = yield* consultas
      .select({
        url: destinosWebhook.url,
        segredoProtegido: destinosWebhook.segredoProtegido,
        removidoEm: destinosWebhook.removidoEm,
      })
      .from(destinosWebhook)
      .where(eq(destinosWebhook.id, gravada.destinoId));
    yield* consultas.insert(tentativasWebhook).values({
      empresaId: tarefa.empresaId,
      entregaId: gravada.id,
      numero,
      iniciadaEm: agora,
    });
    return {
      enviarAte: inicio + prazoEnvioMs,
      eventoId: gravada.eventoId,
      corpo: gravada.corpo,
      destino:
        destino !== undefined && destino.removidoEm === null
          ? {
              destinoId: gravada.destinoId,
              url: destino.url,
              segredoProtegido: destino.segredoProtegido,
            }
          : null,
    };
  });

const fecharTentativa = (
  tx: TransacaoComContexto,
  tarefa: TarefaWebhook,
  numero: number,
  resultado: ResultadoTentativa,
  codigoResposta: number | null,
) =>
  Effect.gen(function* () {
    const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
    const { consultas } = tx;
    const entregaConfirmada =
      resultado === "entregue" || resultado === "entregue_falha_liberacao";
    const situacao = entregaConfirmada
      ? transicionarEntrega("tentando", { type: "entregar" })
      : resultado === "cancelada"
        ? transicionarEntrega("tentando", { type: "cancelar" })
        : transicionarEntrega("tentando", {
            type: numero >= maxRetriesFilaEventos + 1 ? "esgotar" : "falhar",
          });
    if (situacao === null) return;
    yield* consultas
      .update(entregasWebhook)
      .set({
        situacao,
        codigoResposta,
      })
      .where(
        and(
          eq(entregasWebhook.id, tarefa.entregaId),
          eq(entregasWebhook.tentativas, numero),
          eq(entregasWebhook.situacao, "tentando"),
        ),
      );
    if (entregaConfirmada) {
      yield* consultas
        .update(entregasWebhook)
        .set({ situacao, codigoResposta })
        .where(
          and(
            eq(entregasWebhook.id, tarefa.entregaId),
            inArray(entregasWebhook.situacao, estadosAceitamEntrega),
          ),
        );
    }
    yield* consultas
      .update(tentativasWebhook)
      .set({
        finalizadaEm: agora,
        resultado,
        codigoResposta,
      })
      .where(
        and(
          eq(tentativasWebhook.entregaId, tarefa.entregaId),
          eq(tentativasWebhook.numero, numero),
          or(
            isNull(tentativasWebhook.finalizadaEm),
            inArray(tentativasWebhook.resultado, [
              "encerrada_por_nova_tentativa",
              "encerrada_por_entrega",
              "esgotada",
            ]),
          ),
        ),
      );
    if (entregaConfirmada) {
      yield* consultas
        .update(tentativasWebhook)
        .set({ resultado: "encerrada_por_entrega", finalizadaEm: agora })
        .where(
          and(
            eq(tentativasWebhook.entregaId, tarefa.entregaId),
            ne(tentativasWebhook.numero, numero),
            isNull(tentativasWebhook.finalizadaEm),
          ),
        );
    }
  });

export const esgotarEntregaWebhook = (
  banco: BancoComContexto,
  tarefa: TarefaWebhook,
) =>
  banco.executar({ empresaId: tarefa.empresaId, usuarioId: null }, (tx) =>
    Effect.gen(function* () {
      const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
      const { consultas } = tx;
      const [atual] = yield* consultas
        .select({
          situacao: entregasWebhook.situacao,
          tentativas: entregasWebhook.tentativas,
        })
        .from(entregasWebhook)
        .where(eq(entregasWebhook.id, tarefa.entregaId));
      if (atual === undefined)
        return yield* Effect.fail(
          new Error("Entrega de webhook não encontrada"),
        );
      const situacao = transicionarEntrega(atual.situacao, { type: "esgotar" });
      if (situacao !== null) {
        const [gravada] = yield* consultas
          .update(entregasWebhook)
          .set({ situacao })
          .where(
            and(
              eq(entregasWebhook.id, tarefa.entregaId),
              eq(entregasWebhook.situacao, atual.situacao),
              eq(entregasWebhook.tentativas, atual.tentativas),
            ),
          )
          .returning({ id: entregasWebhook.id });
        if (gravada === undefined)
          return yield* Effect.fail(
            new Error("O esgotamento concorreu com outra execução da entrega"),
          );
      }
      yield* consultas
        .update(tentativasWebhook)
        .set({
          resultado:
            atual.situacao === "entregue"
              ? "encerrada_por_entrega"
              : "esgotada",
          finalizadaEm: agora,
        })
        .where(
          and(
            eq(tentativasWebhook.entregaId, tarefa.entregaId),
            isNull(tentativasWebhook.finalizadaEm),
          ),
        );
    }),
  );

export class WebhookRecusado extends Error {
  constructor(
    readonly codigoResposta: number,
    readonly falhaLiberacao: FalhaLiberacaoRespostaWebhook | null,
    readonly falhaRegistroLiberacao: FalhaRegistroLiberacaoWebhook | null,
  ) {
    super("Destino recusou o webhook");
  }
}

export class FalhaRegistroTentativaWebhook extends Error {
  readonly _tag = "FalhaRegistroTentativaWebhook";
  constructor(
    readonly causaOriginal:
      | Effect.Error<ReturnType<EnviarWebhook>>
      | Cause.TimeoutError
      | PrazoEnvioWebhook
      | WebhookRecusado,
    readonly falhaRegistro:
      ErroBanco | FalhaPublicacaoEventos | FalhaTransacaoAmbiente,
  ) {
    super("Falha ao registrar resultado da tentativa de webhook", {
      cause: causaOriginal,
    });
  }
}

export class FalhaConclusaoRespostaWebhook extends Error {
  readonly _tag = "FalhaConclusaoRespostaWebhook";
  constructor(
    readonly codigoResposta: number,
    readonly falhaConclusao:
      ErroBanco | FalhaPublicacaoEventos | FalhaTransacaoAmbiente,
    readonly falhaLiberacao: FalhaLiberacaoRespostaWebhook | null,
    readonly falhaRegistroLiberacao: FalhaRegistroLiberacaoWebhook | null,
  ) {
    super("Falha ao concluir o registro da resposta de webhook", {
      cause: falhaConclusao,
    });
  }
}

export class ResultadoHttpNaoRegistrado extends Error {
  readonly _tag = "ResultadoHttpNaoRegistrado";
  constructor() {
    super("Resultado HTTP da tentativa não está registrado");
  }
}

export class FalhaRegistroLiberacaoWebhook extends Error {
  readonly _tag = "FalhaRegistroLiberacaoWebhook";
  constructor(
    readonly falhaLiberacao: FalhaLiberacaoRespostaWebhook,
    readonly falhaRegistro:
      | ErroBanco
      | FalhaPublicacaoEventos
      | FalhaTransacaoAmbiente
      | Cause.TimeoutError
      | ResultadoHttpNaoRegistrado,
  ) {
    super("Falha ao registrar a liberação da resposta de webhook", {
      cause: falhaRegistro,
    });
  }
}

export const executarTentativaWebhook = (
  banco: BancoComContexto,
  tarefa: TarefaWebhook,
  numero: number,
  enviar: EnviarWebhook,
) =>
  Effect.gen(function* () {
    const contexto = { empresaId: tarefa.empresaId, usuarioId: null };
    const entrega = yield* banco.executar(contexto, (tx) =>
      iniciarTentativa(tx, tarefa, numero),
    );
    if (entrega === null) return;
    const concluir = (resultado: ResultadoTentativa, codigo: number | null) =>
      banco.executar(contexto, (tx) =>
        fecharTentativa(tx, tarefa, numero, resultado, codigo),
      );
    if (entrega.destino === null) {
      yield* concluir("cancelada", null);
      return;
    }
    const liberacaoRef = yield* Ref.make<Result.Result<
      void,
      FalhaLiberacaoRespostaWebhook | FalhaRegistroLiberacaoWebhook
    > | null>(null);
    const restante = entrega.enviarAte - (yield* Clock.currentTimeMillis);
    if (restante <= 0) {
      const prazo = new PrazoEnvioWebhook({ enviarAte: entrega.enviarAte });
      yield* concluir("prazo", null).pipe(
        Effect.mapError((erro) => new FalhaRegistroTentativaWebhook(prazo, erro)),
      );
      return yield* prazo;
    }
    const resultado = yield* Effect.acquireUseRelease(
      enviar({
        enviarAte: entrega.enviarAte,
        empresaId: tarefa.empresaId,
        ...entrega.destino,
        corpo: entrega.corpo,
        eventoId: entrega.eventoId,
      }).pipe(Effect.timeout(restante)),
      (resposta) =>
        Effect.gen(function* () {
          const codigo = resposta.codigoResposta;
          const fechamento = yield* concluir(
            codigo >= 200 && codigo < 300 ? "entregue" : "http",
            codigo,
          ).pipe(Effect.result);
          return { codigo, fechamento };
        }),
      (resposta, saida) =>
        Effect.gen(function* () {
          const liberacao = yield* resposta.liberar.pipe(Effect.result);
          if (Result.isSuccess(liberacao)) {
            yield* Ref.set(liberacaoRef, liberacao);
            return;
          }
          const falhaLiberacao = liberacao.failure;
          const codigo = resposta.codigoResposta;
          const registro = yield* banco
            .executar(contexto, (tx) =>
              Effect.gen(function* () {
                const [atualizada] = yield* tx.consultas
                  .update(tentativasWebhook)
                  .set({
                    resultado:
                      codigo >= 200 && codigo < 300
                        ? "entregue_falha_liberacao"
                        : "http_falha_liberacao",
                  })
                  .where(
                    and(
                      eq(tentativasWebhook.entregaId, tarefa.entregaId),
                      eq(tentativasWebhook.numero, numero),
                      eq(
                        tentativasWebhook.resultado,
                        codigo >= 200 && codigo < 300 ? "entregue" : "http",
                      ),
                    ),
                  )
                  .returning({ numero: tentativasWebhook.numero });
                if (atualizada === undefined) {
                  return yield* Effect.fail(new ResultadoHttpNaoRegistrado());
                }
              }),
            )
            .pipe(
              Effect.timeout("5 seconds"),
              Effect.mapError(
                (falhaRegistro) =>
                  new FalhaRegistroLiberacaoWebhook(
                    falhaLiberacao,
                    falhaRegistro,
                  ),
              ),
              Effect.result,
            );
          const desfecho = Result.isFailure(registro) ? registro : liberacao;
          if (Exit.hasInterrupts(saida)) {
            return yield* Effect.fail(desfecho.failure);
          }
          yield* Ref.set(liberacaoRef, desfecho);
        }),
    ).pipe(Effect.result);
    if (Result.isFailure(resultado)) {
      const causa = resultado.failure;
      if (
        causa._tag === "FalhaLiberacaoRespostaWebhook" ||
        causa._tag === "FalhaRegistroLiberacaoWebhook"
      ) {
        return yield* Effect.fail(causa);
      }
      let resultadoTentativa: ResultadoTentativa;
      switch (causa._tag) {
        case "TimeoutError":
          resultadoTentativa = "prazo";
          break;
        case "ProtecaoWebhookIndisponivel":
          switch (causa.etapa) {
            case "validar_chave":
              resultadoTentativa = "protecao_validar_chave";
              break;
            case "importar_chave":
              resultadoTentativa = "protecao_importar_chave";
              break;
            case "selar":
              resultadoTentativa = "protecao_selar";
              break;
          }
          break;
        case "SegredoWebhookInvalido":
          switch (causa.etapa) {
            case "validar_envelope":
              resultadoTentativa = "segredo_validar_envelope";
              break;
            case "autenticar_envelope":
              resultadoTentativa = "segredo_autenticar_envelope";
              break;
          }
          break;
        case "FalhaAssinaturaWebhook":
          switch (causa.etapa) {
            case "importar_chave":
              resultadoTentativa = "assinatura_importar_chave";
              break;
            case "assinar":
              resultadoTentativa = "assinatura_assinar";
              break;
            case "preparar_requisicao":
              resultadoTentativa = "assinatura_preparar_requisicao";
              break;
          }
          break;
        case "FalhaTransporteWebhook":
          if (causa.cause instanceof DOMException) {
            switch (causa.cause.name) {
              case "TimeoutError":
                resultadoTentativa = "prazo";
                break;
              case "AbortError":
                resultadoTentativa = "transporte_abortado";
                break;
              case "NetworkError":
                resultadoTentativa = "transporte_rede";
                break;
              default:
                resultadoTentativa = "transporte";
            }
          } else if (causa.cause instanceof TypeError) {
            resultadoTentativa = "transporte_type_error";
          } else {
            resultadoTentativa = "transporte";
          }
          break;
        default: {
          const impossivel: never = causa;
          return impossivel;
        }
      }
      yield* concluir(resultadoTentativa, null).pipe(
        Effect.mapError(
          (falhaRegistro) =>
            new FalhaRegistroTentativaWebhook(causa, falhaRegistro),
        ),
      );
      return yield* Effect.fail(resultado.failure);
    }
    const { codigo, fechamento } = resultado.success;
    const liberacao = yield* Ref.get(liberacaoRef);
    const falhaSecundaria =
      liberacao !== null && Result.isFailure(liberacao)
        ? liberacao.failure
        : null;
    const falhaLiberacao =
      falhaSecundaria instanceof FalhaRegistroLiberacaoWebhook
        ? falhaSecundaria.falhaLiberacao
        : falhaSecundaria;
    const falhaRegistroLiberacao =
      falhaSecundaria instanceof FalhaRegistroLiberacaoWebhook
        ? falhaSecundaria
        : null;
    if (codigo >= 200 && codigo < 300) {
      if (Result.isFailure(fechamento)) {
        return yield* Effect.fail(
          new FalhaConclusaoRespostaWebhook(
            codigo,
            fechamento.failure,
            falhaLiberacao,
            falhaRegistroLiberacao,
          ),
        );
      }
      if (falhaSecundaria instanceof FalhaRegistroLiberacaoWebhook) {
        return yield* Effect.fail(falhaSecundaria);
      }
      if (falhaLiberacao !== null) return yield* Effect.fail(falhaLiberacao);
      return;
    }
    const recusado = new WebhookRecusado(
      codigo,
      falhaLiberacao,
      falhaRegistroLiberacao,
    );
    if (Result.isFailure(fechamento)) {
      return yield* Effect.fail(
        new FalhaRegistroTentativaWebhook(recusado, fechamento.failure),
      );
    }
    return yield* Effect.fail(recusado);
  });
