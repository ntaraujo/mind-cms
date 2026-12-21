import { midiasDemonstracaoSchema } from "@mind/contrato";
import { Cause, Data, Effect, Redacted, Schema } from "effect";

import { credenciaisR2 } from "../../servidor/modulos/midia/r2";
import { chaveDoArquivo } from "../../servidor/modulos/midia/servico";

// Envia ao R2 os vídeos e as legendas que o manifesto MIND_DEMO_MIDIAS lista,
// lidos de packages/ui/public/midia, nas chaves que a carga da demonstração
// inspeciona. Roda antes da carga, com o bucket já criado pelo deploy.

class FalhaEnvioMidia extends Data.TaggedError("FalhaEnvioMidia")<{
  readonly nome: string;
  readonly etapa: "arquivo ausente" | "extensao" | "envio";
  readonly causa: Redacted.Redacted<unknown>;
}> {}

const obrigatoria = (nome: string) => {
  const valor = process.env[nome];
  if (valor === undefined || valor.trim() === "")
    throw new Error(`Defina ${nome}`);
  return valor;
};

const midias = (() => {
  try {
    return midiasDemonstracaoSchema.parse(
      JSON.parse(obrigatoria("MIND_DEMO_MIDIAS")),
    );
  } catch (causa) {
    throw new Error("MIND_DEMO_MIDIAS inválido", {
      cause: Redacted.make(causa),
    });
  }
})();
const configuracao = Schema.decodeUnknownExit(credenciaisR2)(
  obrigatoria("MIDIA_UPLOAD"),
);
if (configuracao._tag === "Failure")
  throw new Error("MIDIA_UPLOAD inválido", {
    cause: Redacted.make(configuracao.cause),
  });
const { endpoint, bucketName, region, accessKeyId, secretAccessKey } =
  configuracao.value;
const r2 = new Bun.S3Client({
  endpoint: endpoint.href,
  bucket: bucketName,
  region,
  accessKeyId,
  secretAccessKey,
});
const raizMidia = new URL("../../ui/public/midia/", import.meta.url);

const enviar = Effect.forEach(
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
      console.log(`Enviado: ${nome} (${bytes} bytes)`);
    }),
  { discard: true },
);

const detalhe = (causa: unknown) =>
  causa instanceof Error ? `; ${causa.name}: ${causa.message}` : "";

const resultado = await Effect.runPromiseExit(enviar);
if (resultado._tag === "Failure") {
  for (const razao of resultado.cause.reasons)
    console.error(
      Cause.isFailReason(razao)
        ? `Falha no envio de ${razao.error.nome}: ${razao.error.etapa}${detalhe(Redacted.value(razao.error.causa))}`
        : "Falha no envio das mídias: defeito ou interrupção",
    );
  process.exitCode = 1;
} else {
  console.log(`${midias.arquivos.size} mídias da demonstração no R2.`);
}
