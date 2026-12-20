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
    const [destino] = yield* consultas
      .select({ id: destinosWebhook.id })
      .from(destinosWebhook)
      .where(destinoAtivo(destinoId));
    if (destino === undefined) return null;
    const linhas = yield* consultas
      .select({
        id: entregasWebhook.id,
        eventoId: entregasWebhook.eventoId,
        tipo: entregasWebhook.tipo,
        situacao: entregasWebhook.situacao,
        tentativas: entregasWebhook.tentativas,
        ultimaTentativaEm: entregasWebhook.ultimaTentativaEm,
        codigoResposta: entregasWebhook.codigoResposta,
        resultadoUltimaTentativa: tentativasWebhook.resultado,
      })
      .from(entregasWebhook)
      .leftJoin(
        tentativasWebhook,
        and(
          eq(tentativasWebhook.empresaId, entregasWebhook.empresaId),
          eq(tentativasWebhook.entregaId, entregasWebhook.id),
          eq(tentativasWebhook.numero, entregasWebhook.tentativas),
        ),
      )
      .where(eq(entregasWebhook.destinoId, destinoId))
      .orderBy(
        desc(entregasWebhook.ultimaTentativaEm),
        asc(entregasWebhook.id),
      );
    return linhas.map((linha): EntregaWebhook => ({
      ...linha,
      ultimaTentativaEm:
        linha.ultimaTentativaEm === null
          ? null
          : new Date(linha.ultimaTentativaEm).toISOString(),
    }));
  });
