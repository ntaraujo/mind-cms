import type { ArquivoMidiaId, ContextoAutenticado } from "@mind/contrato";
import { Data, Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { arquivosMidia } from "./schema";
import {
  MetadadosMidiaInvalidos,
  MidiaNaoEncontrada,
  prepararEscopoCatalogoMidia,
  type ArmazenamentoMidia,
} from "./servico";

export type ObjetoMidiaDemonstracao = {
  readonly id: ArquivoMidiaId;
  readonly chaveR2: string;
  readonly criadoEm: string;
} & (
  | { readonly tipo: "video"; readonly duracaoSegundos: number }
  | { readonly tipo: "transcricao"; readonly duracaoSegundos: null }
);

export class ContextoCargaMidiaInvalido extends Data.TaggedError(
  "ContextoCargaMidiaInvalido",
)<{}> {}

const inspecionarMidiaDemonstracao = (
  armazenamento: Pick<ArmazenamentoMidia, "inspecionar">,
  arquivo: ObjetoMidiaDemonstracao,
) =>
  Effect.gen(function* () {
    const objeto = yield* armazenamento.inspecionar(arquivo.chaveR2);
    if (objeto === null) return yield* new MidiaNaoEncontrada();

    const contentType = objeto.contentType?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== (arquivo.tipo === "video" ? "video/mp4" : "text/vtt"))
      return yield* new MetadadosMidiaInvalidos();

    return {
      ...arquivo,
      tamanhoBytes: objeto.tamanho,
      etag: objeto.etag,
      escopo: "catalogo" as const,
      empresaId: null,
    } satisfies typeof arquivosMidia.$inferInsert;
  });

export const registrarMidiasDemonstracao = (
  banco: BancoComContexto,
  armazenamento: Pick<ArmazenamentoMidia, "inspecionar" | "lerLegenda">,
  plataforma: ContextoAutenticado,
  arquivos: readonly ObjetoMidiaDemonstracao[],
) =>
  Effect.gen(function* () {
    if (!plataforma.papeis.includes("plataforma"))
      return yield* new ContextoCargaMidiaInvalido();

    const metadados = yield* Effect.forEach(arquivos, (arquivo) =>
      inspecionarMidiaDemonstracao(armazenamento, arquivo),
    );
    const legendas = new Map<ArquivoMidiaId, string>();
    for (const arquivo of metadados)
      if (arquivo.tipo === "transcricao")
        legendas.set(arquivo.id, yield* armazenamento.lerLegenda(arquivo));
    yield* banco.executar(plataforma, (transacao) =>
      Effect.gen(function* () {
        yield* prepararEscopoCatalogoMidia(transacao, plataforma);
        for (const arquivo of metadados)
          yield* transacao.consultas.insert(arquivosMidia).values(arquivo);
      }),
    );
    return legendas;
  });
