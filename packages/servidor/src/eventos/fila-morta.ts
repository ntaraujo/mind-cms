import {
  eventoDominioSchema,
  tarefaWebhookSchema,
  tipoTarefaWebhook,
  usuarioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { eq } from "drizzle-orm";
import { Data, Effect, Result } from "effect";
import {
  esgotarEntregaWebhook,
  TentativaWebhookAtiva,
} from "../../modulos/integracoes/entrega";
import { esgotarPublicacoes } from "../../modulos/integracoes/fila";
import { eventosSaida, obrigacoesEvento } from "../banco/schema";
import type { BancoComContexto } from "../banco/servico";
import { arbitrarRecebimento } from "./obrigacoes";
import { encerrarReservaVencida, IndexacaoEmCurso } from "./tutor";
import type { CorpoFilaCompartilhada } from "./fila-compartilhada";
import {
  EventoInvalido,
  FatoNaoConfirmado,
  IdentidadeFatoDivergente,
} from "./consumidor";

class FalhaFilaMorta extends Data.TaggedError("FalhaFilaMorta")<{
  readonly causa: unknown;
}> {}

const esgotarConsumo = (banco: BancoComContexto, envelope: EventoDominio) => {
  const usuarioId = usuarioIdSchema.parse("sistema");
  const contexto =
    envelope.empresa === null
      ? { escopo: "configuracao-global" as const, usuarioId }
      : { empresaId: envelope.empresa, usuarioId };
  return banco.executar(contexto, (tx) =>
    Effect.gen(function* () {
      const [linha] = yield* tx.consultas
        .select()
        .from(eventosSaida)
        .where(eq(eventosSaida.id, envelope.id));
      if (linha === undefined)
        return yield* new FatoNaoConfirmado({ eventoId: envelope.id });
      const fato = eventoDominioSchema.safeParse({
        id: linha.id,
        tipo: linha.tipo,
        versao: linha.versao,
        empresa: linha.empresaId,
        ocorridoEm: new Date(linha.ocorridoEm).toISOString(),
        payload: linha.payload,
      });
      if (!fato.success)
        return yield* new EventoInvalido({ causa: fato.error });
      if (
        fato.data.tipo !== envelope.tipo ||
        fato.data.empresa !== envelope.empresa ||
        fato.data.versao !== envelope.versao
      )
        return yield* new IdentidadeFatoDivergente({ eventoId: envelope.id });
      const obrigacoes = yield* tx.consultas
        .select({ consumidor: obrigacoesEvento.consumidor })
        .from(obrigacoesEvento)
        .where(eq(obrigacoesEvento.eventoId, linha.id))
        .orderBy(obrigacoesEvento.consumidor);
      for (const { consumidor } of obrigacoes) {
        const resultado = yield* arbitrarRecebimento(
          tx,
          fato.data,
          consumidor,
          { destino: "esgotada" },
        );
        if (
          consumidor === "tutor" &&
          resultado === "venceu" &&
          (fato.data.tipo === "aula.publicada" ||
            fato.data.tipo === "documento_apoio.publicado")
        )
          yield* encerrarReservaVencida(tx, fato.data);
        if (consumidor === "integracoes" && resultado === "confirmada")
          yield* esgotarPublicacoes(tx, linha.id, "dlq");
      }
    }),
  );
};

export const consumirMorta = (
  banco: BancoComContexto,
  mensagem: Message<CorpoFilaCompartilhada>,
) =>
  Effect.gen(function* () {
    const operacao = Effect.gen(function* () {
      const corpo = mensagem.body;
      if (
        typeof corpo === "object" &&
        corpo !== null &&
        corpo.tipo === tipoTarefaWebhook
      ) {
        const tarefa = tarefaWebhookSchema.safeParse(corpo);
        if (!tarefa.success)
          return yield* new FalhaFilaMorta({ causa: tarefa.error });
        yield* esgotarEntregaWebhook(banco, tarefa.data);
        return;
      }
      const resultado = eventoDominioSchema.safeParse(corpo);
      if (!resultado.success)
        return yield* new EventoInvalido({ causa: resultado.error });
      yield* esgotarConsumo(banco, resultado.data);
    });
    const desfecho = yield* operacao.pipe(
      Effect.timeout("30 seconds"),
      Effect.result,
    );
    if (Result.isFailure(desfecho)) {
      const causa = desfecho.failure;
      console.error("FalhaFilaMorta", {
        id: mensagem.id,
        numero: mensagem.attempts,
      });
      if (
        causa instanceof TentativaWebhookAtiva ||
        causa instanceof IndexacaoEmCurso
      ) {
        mensagem.retry({
          delaySeconds: Math.max(
            1,
            Math.ceil((Date.parse(causa.expiraEm) - Date.now()) / 1000),
          ),
        });
      } else {
        mensagem.retry();
      }
      return;
    }
    mensagem.ack();
  });
