import type {
  ArquivoMidiaId,
  ContextoAutenticado,
  EntradaCargaMidiaLocal,
  SaidaCargaMidiaLocal,
} from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { arquivosMidia } from "./schema";
import {
  FalhaR2,
  MetadadosMidiaInvalidos,
  MidiaNaoEncontrada,
  chaveDoArquivo,
  prepararEscopoCatalogoMidia,
  type ArmazenamentoMidia,
} from "./servico";

export class ContextoCargaMidiaInvalido extends Data.TaggedError(
  "ContextoCargaMidiaInvalido",
)<{}> {}

const inspecionarMidiaDemonstracao = (
  armazenamento: Pick<ArmazenamentoMidia, "inspecionar">,
  arquivo: EntradaCargaMidiaLocal[number],
) =>
  Effect.gen(function* () {
    const { nome, ...dados } = arquivo;
    const chaveR2 = yield* Effect.try(() =>
      chaveDoArquivo(null, arquivo.id, nome),
    ).pipe(
      Effect.mapError(
        (causa) =>
          new FalhaR2({
            operacao: "inspecionar",
            detalhe: { origem: "metadados", causa: Redacted.make(causa) },
          }),
      ),
    );
    const objeto = yield* armazenamento.inspecionar(chaveR2);
    if (objeto === null) return yield* new MidiaNaoEncontrada();

    const contentType = objeto.contentType?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== (arquivo.tipo === "video" ? "video/mp4" : "text/vtt"))
      return yield* new MetadadosMidiaInvalidos();

    return {
      ...dados,
      chaveR2,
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
  arquivos: EntradaCargaMidiaLocal,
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
    return legendas satisfies SaidaCargaMidiaLocal;
  });
