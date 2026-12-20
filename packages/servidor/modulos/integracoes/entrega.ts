import { entregaWebhookSchema, type TarefaWebhook } from "@mind/contrato";
import { and, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { Cause, Clock, Effect, Result } from "effect";
import type {
  BancoComContexto,
  ErroBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { FalhaPublicacaoEventos } from "../../src/eventos/publicador";
import { destinosWebhook, entregasWebhook, tentativasWebhook } from "./schema";
import { transicionarEntrega } from "./maquina";
import type {
  ProtecaoWebhookIndisponivel,
  SegredoWebhookInvalido,
} from "./segredo";
import type { EnvelopeSegredoWebhook, VinculoSegredoWebhook } from "./segredo";
import type {
  FalhaAssinaturaWebhook,
  FalhaTransporteWebhook,
} from "./transporte";

export type RequisicaoWebhook = VinculoSegredoWebhook & {
  readonly segredoProtegido: EnvelopeSegredoWebhook;
  readonly corpo: string;
  readonly eventoId: typeof entregasWebhook.$inferSelect.eventoId;
};
export type EnviarWebhook = (
  entrada: RequisicaoWebhook,
) => Effect.Effect<
  number,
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
      return yield* Effect.fail(new Error("Entrega de webhook não encontrada"));
    const situacao = transicionarEntrega(atual.situacao, { type: "iniciar" });
    if (situacao === null) return null;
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
    const situacao =
      resultado === "entregue"
        ? transicionarEntrega("tentando", { type: "entregar" })
        : resultado === "cancelada"
          ? transicionarEntrega("tentando", { type: "cancelar" })
          : transicionarEntrega("tentando", { type: "falhar" });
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
    if (resultado === "entregue") {
      yield* consultas
        .update(entregasWebhook)
        .set({ situacao })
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
    if (resultado === "entregue") {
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
  constructor(readonly codigoResposta: number) {
    super("Destino recusou o webhook");
  }
}

export class FalhaRegistroTentativaWebhook extends Error {
  readonly _tag = "FalhaRegistroTentativaWebhook";
  constructor(
    readonly causaOriginal:
      | Effect.Error<ReturnType<EnviarWebhook>>
      | Cause.TimeoutError
      | WebhookRecusado,
    readonly falhaRegistro: ErroBanco | FalhaPublicacaoEventos,
  ) {
    super("Falha ao registrar resultado da tentativa de webhook", {
      cause: causaOriginal,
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
    const resultado = yield* enviar({
      empresaId: tarefa.empresaId,
      ...entrega.destino,
      corpo: entrega.corpo,
      eventoId: entrega.eventoId,
    }).pipe(Effect.timeout("15 seconds"), Effect.result);
    if (Result.isFailure(resultado)) {
      const causa = resultado.failure;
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
    const codigo = resultado.success;
    if (codigo >= 200 && codigo < 300) {
      yield* concluir("entregue", codigo);
      return;
    }
    const recusado = new WebhookRecusado(codigo);
    yield* concluir("http", codigo).pipe(
      Effect.mapError(
        (falhaRegistro) =>
          new FalhaRegistroTentativaWebhook(recusado, falhaRegistro),
      ),
    );
    return yield* Effect.fail(recusado);
  });
