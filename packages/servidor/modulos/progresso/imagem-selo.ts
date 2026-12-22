import interForte from "@expo-google-fonts/inter/900Black/Inter_900Black.ttf";
import interMedia from "@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf";
import type { SeloPublico } from "@mind/contrato";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { Data, Effect, Result, Semaphore } from "effect";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";

import { LARGURA_IMAGEM_SELO, svgDoSelo } from "./desenho-selo";

/** O WebAssembly do resvg não subiu nesta instância do Worker. */
export class FalhaResvg extends Data.TaggedError("FalhaResvg")<{
  readonly causa: unknown;
}> {}

// O WebAssembly do resvg sobe uma vez por instância do Worker; se falhar, a
// próxima imagem tenta de novo. O semáforo faz as imagens simultâneas
// esperarem a mesma subida.
let inicializacao: ReturnType<typeof initWasm> | null = null;
const subidaResvg = Semaphore.makeUnsafe(1);
const prepararResvg = Semaphore.withPermit(
  subidaResvg,
  Effect.tryPromise({
    try: () => {
      if (inicializacao === null) inicializacao = initWasm(resvgWasm);
      return inicializacao;
    },
    catch: (causa) => new FalhaResvg({ causa }),
  }).pipe(
    Effect.tapError(() =>
      Effect.sync(() => {
        inicializacao = null;
      }),
    ),
  ),
);

/** O resvg não desenhou o PNG do selo. */
export class FalhaDesenhoSelo extends Data.TaggedError("FalhaDesenhoSelo")<{
  readonly causa: unknown;
}> {}

/** O PNG da prévia do selo, desenhado com resvg (WebAssembly) e Inter. */
export const pngDoSelo = (selo: SeloPublico) =>
  prepararResvg.pipe(
    Effect.andThen(
      Effect.gen(function* () {
        const liberar: (() => void)[] = [];
        const renderizar = Effect.try(() => {
          const desenho = new Resvg(svgDoSelo(selo), {
            fitTo: { mode: "width", value: LARGURA_IMAGEM_SELO },
            font: {
              fontBuffers: [
                new Uint8Array(interForte),
                new Uint8Array(interMedia),
              ],
              defaultFontFamily: "Inter",
              loadSystemFonts: false,
            },
          });
          liberar.push(() => desenho.free());
          const imagem = desenho.render();
          liberar.push(() => imagem.free());
          return imagem.asPng();
        });
        const png = yield* Effect.result(renderizar);
        const falhas = Result.isFailure(png) ? [png.failure] : [];
        for (const liberarRecurso of liberar.reverse()) {
          const resultado = yield* Effect.result(Effect.try(liberarRecurso));
          if (Result.isFailure(resultado)) falhas.push(resultado.failure);
        }
        if (Result.isFailure(png) || falhas.length > 0)
          return yield* new FalhaDesenhoSelo({
            causa: new AggregateError(falhas, "Falha ao gerar o PNG do selo"),
          });
        return png.success;
      }).pipe(Effect.uninterruptible),
    ),
  );
