import type {
  ArquivoMidiaId,
  AulaPersistida,
  FalhaEmissaoMidia,
  LeituraMidiaAula,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Cause, Console, Effect } from "effect";

export const apresentarAula = (
  aula: AulaPersistida,
  prepararLeitura: (
    ids: readonly ArquivoMidiaId[],
  ) => Effect.Effect<
    (id: ArquivoMidiaId) => Effect.Effect<string, FalhaEmissaoMidia>
  >,
) =>
  Effect.gen(function* () {
    const arquivos = new Set<ArquivoMidiaId>();
    for (const bloco of aula.blocos) {
      if ("arquivoId" in bloco) arquivos.add(bloco.arquivoId);
      if (bloco.tipo === "video") arquivos.add(bloco.legendaId);
    }
    const lerMidia = yield* prepararLeitura([...arquivos]);
    // A falha de uma mídia fica com a mídia: o bloco sai marcado como falho e
    // a aula segue (§2.4).
    const resolver = (arquivoId: ArquivoMidiaId) =>
      lerMidia(arquivoId).pipe(
        Effect.map((url): LeituraMidiaAula => ({
          situacao: "disponivel",
          url,
        })),
        Effect.catch(({ arquivoId, causa }) => {
          const codigo =
            causa instanceof ORPCError
              ? causa.code
              : Cause.isTimeoutError(causa)
                ? "PRAZO_EMISSAO"
                : "FALHA_EMISSAO";
          const origem = causa instanceof ORPCError ? causa.cause : causa;
          return Console.error("Falha na emissão de mídia da aula", {
            arquivoId,
            codigo,
            origem:
              origem instanceof Error &&
              "_tag" in origem &&
              typeof origem._tag === "string"
                ? origem._tag
                : null,
          }).pipe(
            Effect.as({
              situacao: "falhou",
              codigo,
            } satisfies LeituraMidiaAula),
          );
        }),
      );
    const emissoes = new Map<ArquivoMidiaId, ReturnType<typeof resolver>>();
    return yield* montarAula(aula, (id) => {
      const existente = emissoes.get(id);
      if (existente !== undefined) return existente;
      const emissao = Effect.runSync(Effect.cached(resolver(id)));
      emissoes.set(id, emissao);
      return emissao;
    });
  });

const montarAula = (
  aula: AulaPersistida,
  emitir: (arquivoId: ArquivoMidiaId) => Effect.Effect<LeituraMidiaAula>,
) =>
  Effect.forEach(
    aula.blocos,
    (bloco) =>
      Effect.gen(function* () {
        const { id, tipo } = bloco;
        switch (tipo) {
          case "video": {
            const { arquivoId, legendaId, duracaoSegundos } = bloco;
            const [url, legendasUrl] = yield* Effect.all(
              [emitir(arquivoId), emitir(legendaId)],
              { concurrency: 2 },
            );
            return { id, tipo, duracaoSegundos, url, legendasUrl };
          }
          case "imagem":
            return {
              id,
              tipo,
              descricao: bloco.descricao,
              legenda: bloco.legenda,
              url: yield* emitir(bloco.arquivoId),
            };
          case "material":
            return {
              id,
              tipo,
              titulo: bloco.titulo,
              url: yield* emitir(bloco.arquivoId),
            };
          case "texto":
          case "aplique":
            return { id, tipo, conteudo: bloco.conteudo };
          case "citacao":
            return { id, tipo, texto: bloco.texto, autoria: bloco.autoria };
          case "reflita":
            return { id, tipo, pergunta: bloco.pergunta };
        }
      }),
    { concurrency: "unbounded" },
  ).pipe(
    Effect.map((blocos) => {
      const { id, titulo, duracaoMinutos, tipo } = aula;
      return tipo === "ao_vivo"
        ? { id, titulo, duracaoMinutos, tipo, blocos, encontro: aula.encontro }
        : { id, titulo, duracaoMinutos, tipo, blocos };
    }),
  );
