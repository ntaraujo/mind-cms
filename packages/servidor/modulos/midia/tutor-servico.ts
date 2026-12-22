import {
  marcaAuditoria,
  midiaTutorServicoContrato,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type {
  criarDefinidores,
  criarNegacaoIndexacao,
} from "../../src/rotas/contexto";
import { arquivosMidia } from "./schema";
import { lerLegendaR2, MidiaNaoEncontrada } from "./servico";

export const criarRotasMidiaTutorServico = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacao: TransacaoComContexto | null,
  /** A publicação atual da aula do fato; a falha sobe com a causa. */
  lerPublicacaoAtual: Effect.Effect<PublicacaoAtualAulaParaIndice, unknown>,
  bucket: R2Bucket,
  negar: ReturnType<typeof criarNegacaoIndexacao>,
) => ({
  lerLegenda: comServico(midiaTutorServicoContrato.lerLegenda).handler(
    ({ context, input, errors, signal }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (
            transacao === null ||
            context.servico !== "tutor" ||
            context.fato.tipo !== "aula.publicada"
          )
            return yield* negar(
              context,
              midiaTutorServicoContrato.lerLegenda[marcaAuditoria].recurso,
              errors.SEM_PERMISSAO(),
            );
          const { aula, versaoId } = yield* lerPublicacaoAtual;
          if (versaoId !== input.versaoId)
            return yield* Effect.fail(errors.CONFLITO());
          const bloco = aula.blocos.find((item) => item.id === input.blocoId);
          if (bloco === undefined || bloco.tipo !== "video")
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          return yield* Effect.gen(function* () {
            const [arquivo] = yield* transacao.consultas
              .select({
                chaveR2: arquivosMidia.chaveR2,
                etag: arquivosMidia.etag,
                tipo: arquivosMidia.tipo,
              })
              .from(arquivosMidia)
              .where(
                and(
                  eq(arquivosMidia.id, bloco.legendaId),
                  eq(arquivosMidia.escopo, "catalogo"),
                ),
              )
              .pipe(transacao.noNivelAtual);
            if (arquivo === undefined || arquivo.tipo !== "transcricao")
              return yield* new MidiaNaoEncontrada();
            const webvtt = yield* lerLegendaR2(bucket, arquivo);
            return { webvtt };
          }).pipe(
            Effect.catchTag("LegendaAlterada", (cause) =>
              Effect.fail(errors.CONFLITO({ cause })),
            ),
            Effect.catchTag("MidiaNaoEncontrada", (cause) =>
              Effect.fail(errors.NAO_ENCONTRADO({ cause })),
            ),
          );
        }),
        { signal },
      ),
  ),
});
