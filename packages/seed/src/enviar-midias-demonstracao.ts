import { BunRuntime } from "@effect/platform-bun";
import { Console, Data, Effect, Redacted } from "effect";

import { decodificarCredenciaisR2 } from "../../servidor/modulos/midia/r2";
import { chaveDoArquivo } from "../../servidor/modulos/midia/servico";
import {
  ConfiguracaoCargaInvalida,
  lerMidiasDemonstracao,
  obrigatoria,
} from "./carga-demonstracao";

// Envia ao R2 os vídeos e as legendas que o manifesto MIND_DEMO_MIDIAS lista,
// lidos de packages/ui/public/midia, nas chaves que a carga da demonstração
// inspeciona. Roda antes da carga, com o bucket já criado pelo deploy.

class FalhaEnvioMidia extends Data.TaggedError("FalhaEnvioMidia")<{
  readonly nome: string;
  readonly etapa: "arquivo ausente" | "extensao" | "leitura" | "envio";
  readonly causa: Redacted.Redacted<unknown>;
}> {
  override readonly message = `Falha no envio de ${this.nome}: ${this.etapa}`;
}

const configuracaoInvalida = (causa: unknown) =>
  new ConfiguracaoCargaInvalida({
    mensagem: "MIDIA_UPLOAD inválido",
    causa: Redacted.make(causa),
  });

const raizMidia = new URL("../../ui/public/midia/", import.meta.url);

const enviar = Effect.gen(function* () {
  const midias = yield* lerMidiasDemonstracao();
  const upload = yield* obrigatoria("MIDIA_UPLOAD");
  const { endpoint, bucketName, region, accessKeyId, secretAccessKey } =
    yield* decodificarCredenciaisR2(upload).pipe(
      Effect.mapError(configuracaoInvalida),
    );
  const r2 = yield* Effect.try({
    try: () =>
      new Bun.S3Client({
        endpoint: endpoint.href,
        bucket: bucketName,
        region,
        accessKeyId,
        secretAccessKey,
      }),
    catch: configuracaoInvalida,
  });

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
        etapa: "leitura",
        causa: Redacted.make(causa),
      });
    const arquivo = yield* Effect.try({
      try: () => Bun.file(new URL(nome, raizMidia)),
      catch: falhaLeitura,
    });
    const existe = yield* Effect.tryPromise({
      try: () => arquivo.exists(),
      catch: falhaLeitura,
    });
    if (!existe)
      return yield* new FalhaEnvioMidia({
        nome,
        etapa: "arquivo ausente",
        causa: Redacted.make(new Error("Arquivo ausente na pasta de mídia")),
      });
    const bytes = yield* Effect.tryPromise({
      try: () =>
        r2.write(chaveDoArquivo(null, id, nome), arquivo, { type: tipo }),
      catch: (causa) =>
        new FalhaEnvioMidia({
          nome,
          etapa: "envio",
          causa: Redacted.make(causa),
        }),
    });
    yield* Console.log(`Enviado: ${nome} (${bytes} bytes)`);
  }
  yield* Console.log(`${midias.arquivos.size} mídias da demonstração no R2.`);
});

BunRuntime.runMain(enviar);
