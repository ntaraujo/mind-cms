import { entregaWebhookSchema, type TarefaWebhook } from "@mind/contrato";
import { and, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { Clock, Effect, Result } from "effect";
import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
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
          resultadoTentativa = "protecao_indisponivel";
          break;
        case "SegredoWebhookInvalido":
          resultadoTentativa = "segredo_invalido";
          break;
        case "FalhaAssinaturaWebhook":
          resultadoTentativa = "assinatura";
          break;
        case "FalhaTransporteWebhook":
          resultadoTentativa =
            causa.cause instanceof DOMException &&
            causa.cause.name === "TimeoutError"
              ? "prazo"
              : "transporte";
          break;
        default: {
          const impossivel: never = causa;
          return impossivel;
        }
      }
      yield* concluir(resultadoTentativa, null);
      return yield* Effect.fail(resultado.failure);
    }
    const codigo = resultado.success;
    if (codigo >= 200 && codigo < 300) {
      yield* concluir("entregue", codigo);
      return;
    }
    yield* concluir("http", codigo);
    return yield* Effect.fail(new WebhookRecusado(codigo));
  });
