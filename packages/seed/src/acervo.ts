import { Data, Effect } from "effect";

/** Falha ao listar ou ler os arquivos do acervo, com a causa original. */
export class FalhaLeituraAcervo extends Data.TaggedError("FalhaLeituraAcervo")<{
  readonly caminho: string;
  readonly causa: unknown;
}> {}

export const carregarAcervoDemonstracao = () => {
  const raiz = new URL("../conteudo/", import.meta.url);
  return Effect.try({
    try: () =>
      [...new Bun.Glob("**/*.md").scanSync(Bun.fileURLToPath(raiz))]
        .map((caminho) => caminho.replaceAll("\\", "/"))
        .sort(),
    catch: (causa) =>
      new FalhaLeituraAcervo({ caminho: Bun.fileURLToPath(raiz), causa }),
  }).pipe(
    Effect.flatMap((caminhos) =>
      Effect.forEach(
        caminhos,
        (caminho) =>
          Effect.tryPromise({
            try: () => Bun.file(new URL(caminho, raiz)).text(),
            catch: (causa) => new FalhaLeituraAcervo({ caminho, causa }),
          }).pipe(Effect.map((texto) => [caminho, texto] as const)),
        { concurrency: "unbounded" },
      ),
    ),
    Effect.map((pares) => new Map(pares)),
  );
};
