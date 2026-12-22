import { join } from "node:path";
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Console, Data, Effect, Redacted } from "effect";

import { prepararEnvioMidiaLocal } from "../../servidor/src/index";
import { lerMidiasDemonstracao, obrigatoria } from "./carga-demonstracao";

// Envia ao R2 os vídeos e as legendas que o manifesto MIND_DEMO_MIDIAS lista,
// lidos de packages/ui/public/midia, nas chaves que a carga da demonstração
// inspeciona. Roda antes da carga, com o bucket já criado pelo deploy.

class FalhaEnvioMidia extends Data.TaggedError("FalhaEnvioMidia")<{
  readonly nome: string;
  readonly etapa:
    "arquivo ausente" | "extensao" | "leitura" | "envio" | "prazo";
  readonly causa: Redacted.Redacted<unknown>;
}> {
  override readonly message = `Falha no envio de ${this.nome}: ${this.etapa}`;
}

const raizMidia = join(import.meta.dir, "../../ui/public/midia");

const enviar = Effect.gen(function* () {
  const midias = yield* lerMidiasDemonstracao();
  const upload = yield* obrigatoria("MIDIA_UPLOAD");
  const assinar = yield* prepararEnvioMidiaLocal(upload);

  for (const [id, nome] of midias.arquivos) {
    const tipo = nome.endsWith(".mp4")
      ? "video/mp4"
      : nome.endsWith(".vtt")
        ? "text/vtt"
        : null;
    if (tipo === null)
      return yield* new FalhaEnvioMidia({
        nome,
        etapa: "extensao",
        causa: Redacted.make(new Error("Extensão sem tipo de mídia")),
      });
    const falhaLeitura = (causa: unknown) =>
      new FalhaEnvioMidia({
        nome,
        etapa: Cause.isTimeoutError(causa) ? "prazo" : "leitura",
        causa: Redacted.make(causa),
      });
    const arquivo = yield* Effect.try({
      try: () => Bun.file(join(raizMidia, nome)),
      catch: falhaLeitura,
    });
    const existe = yield* Effect.tryPromise(() => arquivo.exists()).pipe(
      Effect.timeout("30 seconds"),
      Effect.mapError(falhaLeitura),
    );
    if (!existe)
      return yield* new FalhaEnvioMidia({
        nome,
        etapa: "arquivo ausente",
        causa: Redacted.make(new Error("Arquivo ausente na pasta de mídia")),
      });
    const falhaEnvio = (causa: unknown) =>
      new FalhaEnvioMidia({
        nome,
        etapa: Cause.isTimeoutError(causa) ? "prazo" : "envio",
        causa: Redacted.make(causa),
      });
    const url = yield* assinar(id, nome, tipo).pipe(
      Effect.mapError(falhaEnvio),
    );
    const resposta = yield* Effect.tryPromise((signal) =>
      fetch(url, {
        method: "PUT",
        headers: { "content-type": tipo },
        body: arquivo,
        redirect: "error",
        signal,
      }),
    ).pipe(Effect.timeout("30 minutes"), Effect.mapError(falhaEnvio));
    if (!resposta.ok)
      return yield* falhaEnvio(new Error(`R2 PUT: ${resposta.status}`));
    yield* Console.log(`Enviado: ${nome} (${arquivo.size} bytes)`);
  }
  yield* Console.log(`${midias.arquivos.size} mídias da demonstração no R2.`);
});

BunRuntime.runMain(enviar);
