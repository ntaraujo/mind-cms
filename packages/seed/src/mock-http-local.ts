import { readFile } from "node:fs/promises";
import { BunRuntime } from "@effect/platform-bun";
import { criarMockHttp } from "@mind/mock";
import { Data, Effect } from "effect";
import { carregarAcervoDemonstracao, FalhaLeituraAcervo } from "./acervo";
import { montarAgendaMetricas, selecionarTurmaDemonstracao } from "./agenda";
import { montarAulasAoVivo } from "./aulas-ao-vivo";
import {
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
} from "./plano-progresso";

/** O arquivo pedido não existe no acervo local: o mock responde 404. */
class MidiaLocalAusente extends Data.TaggedError("MidiaLocalAusente")<{
  readonly nome: string;
}> {}

/** Leitura do arquivo do acervo local falhou por outro motivo. */
class FalhaLeituraMidiaLocal extends Data.TaggedError(
  "FalhaLeituraMidiaLocal",
)<{
  readonly nome: string;
  readonly cause: unknown;
}> {}

/** O caminho pedido não designa um arquivo do acervo local. */
class CaminhoAcervoInvalido extends Data.TaggedError("CaminhoAcervoInvalido")<{
  readonly caminho: string;
}> {}

/** O mock HTTP não pôde ser montado ou servido. */
class FalhaInicioMockHttp extends Data.TaggedError("FalhaInicioMockHttp")<{
  readonly etapa: "montagem" | "servidor";
  readonly causa: unknown;
}> {}

const raizConteudo = new URL("../conteudo/", import.meta.url);

const demonstracao = {
  montarAgendaMetricas,
  selecionarTurmaDemonstracao,
  montarAulasAoVivo,
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
};
const origem = "http://127.0.0.1:8788";
const raizMidia = new URL("../../ui/public/midia/", import.meta.url);

const lerAcervo = (caminho: string, signal: AbortSignal) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const nome = /^\/midia\/([a-z0-9-]+\.(?:vtt|mp4))$/.exec(caminho)?.[1];
      if (nome === undefined)
        return yield* Effect.fail(new CaminhoAcervoInvalido({ caminho }));
      const bytes = yield* Effect.tryPromise({
        try: () => readFile(new URL(nome, raizMidia), { signal }),
        catch: (causa) =>
          causa instanceof Error && "code" in causa && causa.code === "ENOENT"
            ? new MidiaLocalAusente({ nome })
            : new FalhaLeituraMidiaLocal({ nome, cause: causa }),
      });
      return new Response(bytes, {
        headers: {
          "content-type": nome.endsWith(".vtt") ? "text/vtt" : "video/mp4",
        },
      });
    }).pipe(
      Effect.catchIf(
        (falha) => falha instanceof MidiaLocalAusente,
        () => Effect.succeed(new Response(null, { status: 404 })),
      ),
    ),
  );

const servir = Effect.gen(function* () {
  const arquivos = yield* carregarAcervoDemonstracao();
  const caminhosJson = yield* Effect.try({
    try: () => [
      ...new Bun.Glob("**/*.json").scanSync(Bun.fileURLToPath(raizConteudo)),
    ],
    catch: (causa) =>
      new FalhaLeituraAcervo({
        caminho: Bun.fileURLToPath(raizConteudo),
        causa,
      }),
  });
  for (const caminho of caminhosJson) {
    const relativo = caminho.replaceAll("\\", "/");
    const texto = yield* Effect.tryPromise({
      try: () => Bun.file(new URL(relativo, raizConteudo)).text(),
      catch: (causa) => new FalhaLeituraAcervo({ caminho: relativo, causa }),
    });
    arquivos.set(relativo, texto);
  }
  const mock = yield* criarMockHttp(
    arquivos,
    demonstracao,
    origem,
    lerAcervo,
  ).pipe(
    Effect.mapError(
      (causa) => new FalhaInicioMockHttp({ etapa: "montagem", causa }),
    ),
  );
  yield* Effect.try({
    try: () =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: 8788,
        fetch: mock.fetch,
      }),
    catch: (causa) => new FalhaInicioMockHttp({ etapa: "servidor", causa }),
  });
});

BunRuntime.runMain(servir);
