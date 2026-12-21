import type {
  ArquivoMidiaId,
  EntradaCargaMidiaLocal,
  GravacaoDemonstracao,
} from "@mind/contrato";
import { Data, Effect } from "effect";
import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";

export class ReferenciaMidiaInvalida extends Data.TaggedError(
  "ReferenciaMidiaInvalida",
)<{
  readonly id: ArquivoMidiaId;
  readonly referencia:
    | {
        readonly tipo: "bloco";
        readonly versao: number;
        readonly bloco: number;
        readonly campo: "arquivoId" | "legendaId";
      }
    | {
        readonly tipo: "gravacao";
        readonly campo: "arquivoId" | "legendaId";
      };
  readonly motivo: "nome ausente" | "referências incompatíveis";
}> {}

export const montarMidiasDemonstracao = (
  publicacao: Effect.Success<ReturnType<typeof mapearAcervoParaPublicacao>>,
  referencia: Date,
  nomesArquivos: ReadonlyMap<ArquivoMidiaId, string>,
  gravacao: GravacaoDemonstracao,
) =>
  Effect.gen(function* () {
    const arquivos = new Map<ArquivoMidiaId, EntradaCargaMidiaLocal[number]>();
    const adicionar = (
      arquivo: EntradaCargaMidiaLocal[number],
      referencia: ReferenciaMidiaInvalida["referencia"],
    ) =>
      Effect.suspend(() => {
        const existente = arquivos.get(arquivo.id);
        if (
          existente !== undefined &&
          (existente.tipo !== arquivo.tipo ||
            existente.duracaoSegundos !== arquivo.duracaoSegundos)
        )
          return Effect.fail(
            new ReferenciaMidiaInvalida({
              id: arquivo.id,
              referencia,
              motivo: "referências incompatíveis",
            }),
          );
        arquivos.set(arquivo.id, arquivo);
        return Effect.void;
      });
    const criadoEm = referencia.toISOString();
    const nomeDoArquivo = (
      id: ArquivoMidiaId,
      referencia: ReferenciaMidiaInvalida["referencia"],
    ) => {
      const nome = nomesArquivos.get(id);
      return nome === undefined
        ? Effect.fail(
            new ReferenciaMidiaInvalida({
              id,
              referencia,
              motivo: "nome ausente",
            }),
          )
        : Effect.succeed(nome);
    };

    for (const [indiceVersao, versao] of publicacao.versoesAula.entries()) {
      if (!versao.publicada) continue;
      for (const [indiceBloco, bloco] of versao.dados.blocos.entries()) {
        if (bloco.tipo !== "video") continue;
        const arquivo: ReferenciaMidiaInvalida["referencia"] = {
          tipo: "bloco",
          versao: indiceVersao,
          bloco: indiceBloco,
          campo: "arquivoId",
        };
        const legenda: ReferenciaMidiaInvalida["referencia"] = {
          tipo: "bloco",
          versao: indiceVersao,
          bloco: indiceBloco,
          campo: "legendaId",
        };
        yield* adicionar(
          {
            id: bloco.arquivoId,
            nome: yield* nomeDoArquivo(bloco.arquivoId, arquivo),
            criadoEm,
            tipo: "video",
            duracaoSegundos: bloco.duracaoSegundos,
          },
          arquivo,
        );
        yield* adicionar(
          {
            id: bloco.legendaId,
            nome: yield* nomeDoArquivo(bloco.legendaId, legenda),
            criadoEm,
            tipo: "transcricao",
            duracaoSegundos: null,
          },
          legenda,
        );
      }
    }

    const arquivoGravacao: ReferenciaMidiaInvalida["referencia"] = {
      tipo: "gravacao",
      campo: "arquivoId",
    };
    const legendaGravacao: ReferenciaMidiaInvalida["referencia"] = {
      tipo: "gravacao",
      campo: "legendaId",
    };
    yield* adicionar(
      {
        id: gravacao.arquivoId,
        nome: yield* nomeDoArquivo(gravacao.arquivoId, arquivoGravacao),
        criadoEm,
        tipo: "video",
        duracaoSegundos: gravacao.duracaoSegundos,
      },
      arquivoGravacao,
    );
    yield* adicionar(
      {
        id: gravacao.legendaId,
        nome: yield* nomeDoArquivo(gravacao.legendaId, legendaGravacao),
        criadoEm,
        tipo: "transcricao",
        duracaoSegundos: null,
      },
      legendaGravacao,
    );
    return [...arquivos.values()];
  });
