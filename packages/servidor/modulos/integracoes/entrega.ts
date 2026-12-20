import type { TarefaWebhook } from "@mind/contrato";
import { and, eq, lt, ne } from "drizzle-orm";
import { Clock, Effect, Result } from "effect";
import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { destinosWebhook, entregasWebhook, tentativasWebhook } from "./schema";
import type { EnvelopeSegredoWebhook, VinculoSegredoWebhook } from "./segredo";

export type RequisicaoWebhook = VinculoSegredoWebhook & {
  readonly segredoProtegido: EnvelopeSegredoWebhook;
  readonly corpo: string;
  readonly eventoId: typeof entregasWebhook.$inferSelect.eventoId;
};
export type EnviarWebhook = (
  entrada: RequisicaoWebhook,
) => Effect.Effect<number, Error>;
type ResultadoTentativa = Exclude<
  typeof tentativasWebhook.$inferInsert.resultado,
  null | undefined
>;

const iniciarTentativa = (
  tx: TransacaoComContexto,
  tarefa: TarefaWebhook,
  numero: number,
) =>
  Effect.gen(function* () {
    const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
    const { consultas } = tx;
    const [gravada] = yield* consultas
      .update(entregasWebhook)
      .set({
        situacao: "tentando",
        tentativas: numero,
        ultimaTentativaEm: agora,
        codigoResposta: null,
      })
      .where(
        and(
          eq(entregasWebhook.id, tarefa.entregaId),
          lt(entregasWebhook.tentativas, numero),
          ne(entregasWebhook.situacao, "entregue"),
          ne(entregasWebhook.situacao, "cancelada"),
        ),
      )
      .returning({
        id: entregasWebhook.id,
        corpo: entregasWebhook.corpo,
        eventoId: entregasWebhook.eventoId,
        destinoId: entregasWebhook.destinoId,
      });
    if (gravada === undefined) return null;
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
        ),
      );
    yield* consultas
      .update(entregasWebhook)
      .set({
        situacao:
          resultado === "entregue" || resultado === "cancelada"
            ? resultado
            : "falhou",
        codigoResposta,
      })
      .where(
        and(
          eq(entregasWebhook.id, tarefa.entregaId),
          eq(entregasWebhook.tentativas, numero),
        ),
      );
  });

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
    }).pipe(Effect.result);
    if (Result.isFailure(resultado)) {
      yield* concluir("transporte", null);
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
