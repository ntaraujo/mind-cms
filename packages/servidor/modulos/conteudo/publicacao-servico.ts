import {
  marcaAuditoria,
  conteudoPublicacaoServicoContrato,
  type EventoDominio,
  type PublicacaoAtualAulaParaIndice,
  type PublicacaoAtualDocumentoParaIndice,
} from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type {
  criarDefinidores,
  criarNegacaoIndexacao,
} from "../../src/rotas/contexto";
import { exigirLinha } from "./gestao";
import {
  aulasPublicadas,
  cursosPublicados,
  documentosPublicados,
  versoesAula,
  versoesDocumento,
} from "./schema";

class EscopoPublicacaoAusente extends Data.TaggedError(
  "EscopoPublicacaoAusente",
)<{}> {}

const lerAulaPorFato = (
  tx: TransacaoComContexto,
  fato: Extract<EventoDominio, { tipo: "aula.publicada" }>,
) =>
  tx.transacaoAninhada((escopo) =>
    Effect.gen(function* () {
      const { aulaId, cursoId } = fato.payload;
      const anterior = yield* escopo.consultas.execute<{
        aula: string | null;
        curso: string | null;
      }>(
        sql`select current_setting('app.conteudo_fato_aula', true) as aula, current_setting('app.conteudo_fato_curso', true) as curso`,
      );
      const [configuracao] = anterior.rows;
      if (configuracao === undefined)
        return yield* Effect.fail(new EscopoPublicacaoAusente());
      yield* escopo.consultas.execute(
        sql`select set_config('app.conteudo_fato_aula', ${aulaId}, true), set_config('app.conteudo_fato_curso', ${cursoId}, true)`,
      );
      const publicacao = yield* Effect.gen(function* () {
        const linhas = yield* escopo.consultas
          .select({
            versaoId: versoesAula.id,
            dados: versoesAula.dados,
            jornadaId: cursosPublicados.jornadaId,
          })
          .from(aulasPublicadas)
          .innerJoin(
            versoesAula,
            and(
              eq(versoesAula.aulaId, aulasPublicadas.aulaId),
              eq(versoesAula.id, aulasPublicadas.versaoId),
              eq(versoesAula.publicada, true),
            ),
          )
          .leftJoin(cursosPublicados, eq(cursosPublicados.id, cursoId))
          .where(eq(aulasPublicadas.aulaId, aulaId));
        const { versaoId, dados, jornadaId } = yield* exigirLinha(
          linhas,
          "publicação atual de aula",
          aulaId,
        );
        return {
          versaoId,
          aula: { id: aulaId, ...dados },
          cursoId,
          jornadaId,
        } satisfies PublicacaoAtualAulaParaIndice;
      });
      yield* escopo.consultas.execute(
        sql`select set_config('app.conteudo_fato_aula', ${configuracao.aula}, true), set_config('app.conteudo_fato_curso', ${configuracao.curso}, true)`,
      );
      return publicacao;
    }),
  );

const lerDocumentoPorFato = (
  tx: TransacaoComContexto,
  fato: Extract<EventoDominio, { tipo: "documento_apoio.publicado" }>,
) =>
  tx.transacaoAninhada((escopo) =>
    Effect.gen(function* () {
      const { documentoId } = fato.payload;
      const anterior = yield* escopo.consultas.execute<{
        documento: string | null;
      }>(
        sql`select current_setting('app.conteudo_fato_documento', true) as documento`,
      );
      const [configuracao] = anterior.rows;
      if (configuracao === undefined)
        return yield* Effect.fail(new EscopoPublicacaoAusente());
      yield* escopo.consultas.execute(
        sql`select set_config('app.conteudo_fato_documento', ${documentoId}, true)`,
      );
      const publicacao = yield* Effect.gen(function* () {
        const linhas = yield* escopo.consultas
          .select({
            versaoId: versoesDocumento.id,
            dados: versoesDocumento.dados,
          })
          .from(documentosPublicados)
          .innerJoin(
            versoesDocumento,
            and(
              eq(
                versoesDocumento.documentoId,
                documentosPublicados.documentoId,
              ),
              eq(versoesDocumento.id, documentosPublicados.versaoId),
            ),
          )
          .where(eq(documentosPublicados.documentoId, documentoId));
        const { versaoId, dados } = yield* exigirLinha(
          linhas,
          "publicação atual de documento",
          documentoId,
        );
        return {
          versaoId,
          documento: { id: documentoId, ...dados },
        } satisfies PublicacaoAtualDocumentoParaIndice;
      });
      yield* escopo.consultas.execute(
        sql`select set_config('app.conteudo_fato_documento', ${configuracao.documento}, true)`,
      );
      return publicacao;
    }),
  );

export const criarRotasPublicacaoServico = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacao: TransacaoComContexto | null,
  negar: ReturnType<typeof criarNegacaoIndexacao>,
) => ({
  aulaAtual: comServico(conteudoPublicacaoServicoContrato.aulaAtual).handler(
    ({ context, errors, signal }) => {
      if (
        transacao === null ||
        context.servico !== "tutor" ||
        context.fato.tipo !== "aula.publicada"
      )
        return Effect.runPromise(
          negar(
            context,
            conteudoPublicacaoServicoContrato.aulaAtual[marcaAuditoria].recurso,
            errors.SEM_PERMISSAO(),
          ),
        );
      return Effect.runPromise(
        lerAulaPorFato(transacao, context.fato).pipe(
          Effect.catchTag("ConteudoNaoEncontrado", (cause) =>
            Effect.fail(errors.NAO_ENCONTRADO({ cause })),
          ),
        ),
        { signal },
      );
    },
  ),
  documentoAtual: comServico(
    conteudoPublicacaoServicoContrato.documentoAtual,
  ).handler(({ context, errors, signal }) => {
    if (
      transacao === null ||
      context.servico !== "tutor" ||
      context.fato.tipo !== "documento_apoio.publicado"
    )
      return Effect.runPromise(
        negar(
          context,
          conteudoPublicacaoServicoContrato.documentoAtual[marcaAuditoria]
            .recurso,
          errors.SEM_PERMISSAO(),
        ),
      );
    return Effect.runPromise(
      lerDocumentoPorFato(transacao, context.fato).pipe(
        Effect.catchTag("ConteudoNaoEncontrado", (cause) =>
          Effect.fail(errors.NAO_ENCONTRADO({ cause })),
        ),
      ),
      { signal },
    );
  }),
});
