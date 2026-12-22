import { BunRuntime } from "@effect/platform-bun";
import { midiasDemonstracaoSchema } from "@mind/contrato";
import { Cause, Data, Effect, Redacted, Schema } from "effect";

import { credenciaisR2 } from "../../servidor/modulos/midia/r2";
import { chaveDoArquivo } from "../../servidor/modulos/midia/servico";

// Envia ao R2 os vídeos e as legendas que o manifesto MIND_DEMO_MIDIAS lista,
// lidos de packages/ui/public/midia, nas chaves que a carga da demonstração
// inspeciona. Roda antes da carga, com o bucket já criado pelo deploy.

class FalhaEnvioMidia extends Data.TaggedError("FalhaEnvioMidia")<{
  readonly nome: string;
  readonly etapa: "configuracao" | "arquivo ausente" | "extensao" | "envio";
  readonly causa: Redacted.Redacted<unknown>;
}> {}

const falhaConfiguracao = (nome: string, mensagem: string, causa: unknown) =>
  new FalhaEnvioMidia({
    nome,
    etapa: "configuracao",
    causa: Redacted.make(new Error(mensagem, { cause: causa })),
  });

const obrigatoria = (nome: string) =>
  Effect.suspend(() => {
    const valor = process.env[nome];
    return valor === undefined || valor.trim() === ""
      ? Effect.fail(falhaConfiguracao(nome, `Defina ${nome}`, null))
      : Effect.succeed(valor);
  });

const configurar = Effect.gen(function* () {
  const manifesto = yield* obrigatoria("MIND_DEMO_MIDIAS");
  const midias = yield* Effect.try({
    try: () => midiasDemonstracaoSchema.parse(JSON.parse(manifesto)),
    catch: (causa) =>
      falhaConfiguracao("MIND_DEMO_MIDIAS", "MIND_DEMO_MIDIAS inválido", causa),
  });
  const upload = yield* obrigatoria("MIDIA_UPLOAD");
  const { endpoint, bucketName, region, accessKeyId, secretAccessKey } =
    yield* Schema.decodeUnknownEffect(credenciaisR2)(upload).pipe(
      Effect.mapError((causa) =>
        falhaConfiguracao("MIDIA_UPLOAD", "MIDIA_UPLOAD inválido", causa),
      ),
    );
  const r2 = new Bun.S3Client({
    endpoint: endpoint.href,
    bucket: bucketName,
    region,
    accessKeyId,
    secretAccessKey,
  });
  return { midias, r2 };
});
const raizMidia = new URL("../../ui/public/midia/", import.meta.url);

const enviar = ({ midias, r2 }: Effect.Success<typeof configurar>) =>
  Effect.forEach(
    midias.arquivos,
    ([id, nome]) =>
      Effect.gen(function* () {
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
        const arquivo = Bun.file(new URL(nome, raizMidia));
        if (!(yield* Effect.promise(() => arquivo.exists())))
          return yield* new FalhaEnvioMidia({
            nome,
            etapa: "arquivo ausente",
            causa: Redacted.make(
              new Error("Arquivo ausente na pasta de mídia"),
            ),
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
        console.log(`Enviado: ${nome} (${bytes} bytes)`);
      }),
    { discard: true },
  );

const detalhe = (causa: unknown) =>
  causa instanceof Error ? `; ${causa.name}: ${causa.message}` : "";

const principal = Effect.gen(function* () {
  const resultado = yield* configurar.pipe(
    Effect.flatMap((configuracao) =>
      enviar(configuracao).pipe(Effect.as(configuracao.midias.arquivos.size)),
    ),
    Effect.exit,
  );
  if (resultado._tag === "Success") {
    console.log(`${resultado.value} mídias da demonstração no R2.`);
    return;
  }
  for (const razao of resultado.cause.reasons)
    console.error(
      Cause.isFailReason(razao)
        ? `Falha no envio de ${razao.error.nome}: ${razao.error.etapa}${detalhe(Redacted.value(razao.error.causa))}`
        : "Falha no envio das mídias: defeito ou interrupção",
    );
  process.exitCode = 1;
});

BunRuntime.runMain(principal);
