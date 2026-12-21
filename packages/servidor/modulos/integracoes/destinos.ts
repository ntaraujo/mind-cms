import {
  destinoWebhookIdSchema,
  type DestinoWebhook,
  type CadastrarDestinoWebhook,
  type EntregaWebhook,
} from "@mind/contrato";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { Clock, Effect, Redacted } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import { destinosWebhook, entregasWebhook, tentativasWebhook } from "./schema";
import type { ProtecaoWebhook } from "./segredo";

const dados = {
  id: destinosWebhook.id,
  url: destinosWebhook.url,
  eventos: destinosWebhook.eventos,
  criadoEm: destinosWebhook.criadoEm,
};

const normalizarDestinos = (linhas: readonly DestinoWebhook[]) =>
  linhas.map((linha) => ({
    ...linha,
    criadoEm: new Date(linha.criadoEm).toISOString(),
  }));

export const listarDestinos = ({ consultas }: TransacaoComContexto) =>
  consultas
    .select(dados)
    .from(destinosWebhook)
    .where(isNull(destinosWebhook.removidoEm))
    .orderBy(desc(destinosWebhook.criadoEm), asc(destinosWebhook.id))
    .pipe(Effect.map(normalizarDestinos));

export const cadastrarDestino = (
  { consultas }: TransacaoComContexto,
  empresaId: typeof destinosWebhook.$inferInsert.empresaId,
  entrada: CadastrarDestinoWebhook,
  protecao: ProtecaoWebhook,
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    const destino = {
      empresaId,
      id: destinoWebhookIdSchema.parse(crypto.randomUUID()),
      url: entrada.url,
      eventos: [...new Set(entrada.eventos)],
      criadoEm: new Date(agora).toISOString(),
    };
    const segredoProtegido = yield* protecao.selar(
      { empresaId, destinoId: destino.id, url: destino.url },
      Redacted.make(entrada.segredo),
    );
    yield* consultas
      .insert(destinosWebhook)
      .values({ ...destino, segredoProtegido });
    return {
      id: destino.id,
      url: destino.url,
      eventos: destino.eventos,
      criadoEm: destino.criadoEm,
    };
  });

const destinoAtivo = (id: DestinoWebhook["id"]) =>
  and(eq(destinosWebhook.id, id), isNull(destinosWebhook.removidoEm));

export const rotacionarSegredoDestino = (
  { consultas }: TransacaoComContexto,
  empresaId: typeof destinosWebhook.$inferInsert.empresaId,
  destinoId: DestinoWebhook["id"],
  chave: string,
  protecao: ProtecaoWebhook,
) =>
  Effect.gen(function* () {
    const [destino] = yield* consultas
      .select({ url: destinosWebhook.url })
      .from(destinosWebhook)
      .where(destinoAtivo(destinoId));
    if (destino === undefined) return [];
    const segredoProtegido = yield* protecao.selar(
      { empresaId, destinoId, url: destino.url },
      Redacted.make(chave),
    );
    return yield* consultas
      .update(destinosWebhook)
      .set({ segredoProtegido })
      .where(destinoAtivo(destinoId))
      .returning(dados)
      .pipe(Effect.map(normalizarDestinos));
  });

export const alterarEventosDestino = (
  { consultas }: TransacaoComContexto,
  destinoId: DestinoWebhook["id"],
  eventos: DestinoWebhook["eventos"],
) =>
  consultas
    .update(destinosWebhook)
    .set({ eventos: [...new Set(eventos)] })
    .where(destinoAtivo(destinoId))
    .returning(dados)
    .pipe(Effect.map(normalizarDestinos));

export const removerDestino = (
  { consultas }: TransacaoComContexto,
  destinoId: DestinoWebhook["id"],
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    return yield* consultas
      .update(destinosWebhook)
      .set({ removidoEm: new Date(agora).toISOString() })
      .where(destinoAtivo(destinoId))
      .returning(dados)
      .pipe(Effect.map(normalizarDestinos));
  });

export const historicoDestino = (
  { consultas }: TransacaoComContexto,
  destinoId: DestinoWebhook["id"],
) =>
  Effect.gen(function* () {
    const linhas = yield* consultas
      .select({
        destinoId: destinosWebhook.id,
        entrega: {
          id: entregasWebhook.id,
          eventoId: entregasWebhook.eventoId,
          tipo: entregasWebhook.tipo,
          situacao: entregasWebhook.situacao,
          tentativas: entregasWebhook.tentativas,
          ultimaTentativaEm: entregasWebhook.ultimaTentativaEm,
          codigoResposta: entregasWebhook.codigoResposta,
        },
        tentativa: {
          numero: tentativasWebhook.numero,
          iniciadaEm: tentativasWebhook.iniciadaEm,
          finalizadaEm: tentativasWebhook.finalizadaEm,
          resultado: tentativasWebhook.resultado,
          codigoResposta: tentativasWebhook.codigoResposta,
        },
      })
      .from(destinosWebhook)
      .leftJoin(
        entregasWebhook,
        and(
          eq(entregasWebhook.empresaId, destinosWebhook.empresaId),
          eq(entregasWebhook.destinoId, destinosWebhook.id),
        ),
      )
      .leftJoin(
        tentativasWebhook,
        and(
          eq(tentativasWebhook.empresaId, entregasWebhook.empresaId),
          eq(tentativasWebhook.entregaId, entregasWebhook.id),
        ),
      )
      .where(destinoAtivo(destinoId))
      .orderBy(
        desc(entregasWebhook.ultimaTentativaEm),
        asc(entregasWebhook.id),
        asc(tentativasWebhook.numero),
      );
    if (linhas.length === 0) return null;
    const entregas = new Map<EntregaWebhook["id"], EntregaWebhook>();
    for (const { entrega, tentativa } of linhas) {
      if (entrega === null) continue;
      const existente = entregas.get(entrega.id);
      const historicoTentativas =
        existente === undefined ? [] : [...existente.historicoTentativas];
      if (tentativa !== null) {
        historicoTentativas.push({
          ...tentativa,
          iniciadaEm: new Date(tentativa.iniciadaEm).toISOString(),
          finalizadaEm:
            tentativa.finalizadaEm === null
              ? null
              : new Date(tentativa.finalizadaEm).toISOString(),
        });
      }
      entregas.set(entrega.id, {
        ...entrega,
        ultimaTentativaEm:
          entrega.ultimaTentativaEm === null
            ? null
            : new Date(entrega.ultimaTentativaEm).toISOString(),
        historicoTentativas,
      });
    }
    return [...entregas.values()];
  });
