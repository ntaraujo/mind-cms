import { presign } from "@distilled.cloud/aws4signer";
import { Cause, Effect, Redacted, Schema } from "effect";

import {
  FalhaLinkMidia,
  FalhaR2,
  lerLegendaR2,
  type ArmazenamentoMidia,
} from "./servico";
import { assinarLinkLeitura } from "./leitura";

export const credenciaisR2 = Schema.fromJsonString(
  Schema.Struct({
    endpoint: Schema.URLFromString,
    bucketName: Schema.String,
    region: Schema.Literal("auto"),
    accessKeyId: Schema.String,
    secretAccessKey: Schema.String,
  }),
);
export const decodificarCredenciaisR2 =
  Schema.decodeUnknownEffect(credenciaisR2);

export const criarArmazenamentoR2 = (
  bucket: R2Bucket,
  credenciaisUpload: string,
  origemLeitura: string,
  segredoLeitura: Redacted.Redacted<string>,
): ArmazenamentoMidia => ({
  lerLegenda: (arquivo) => lerLegendaR2(bucket, arquivo),
  inspecionar: (chaveR2) =>
    Effect.tryPromise(() => bucket.head(chaveR2)).pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError((causa) =>
        Cause.isTimeoutError(causa)
          ? new FalhaR2({
              operacao: "inspecionar",
              detalhe: { origem: "prazo", causa: Redacted.make(causa) },
            })
          : new FalhaR2({
              operacao: "inspecionar",
              detalhe: { origem: "armazenamento", causa: Redacted.make(causa) },
            }),
      ),
      Effect.map((objeto) =>
        objeto === null
          ? null
          : {
              tamanho: objeto.size,
              etag: objeto.etag,
              contentType: objeto.httpMetadata?.contentType,
            },
      ),
    ),

  assinarUpload: (chaveR2, cabecalhos, validadeSegundos) =>
    Effect.gen(function* () {
      const s3 =
        yield* Schema.decodeUnknownEffect(credenciaisR2)(credenciaisUpload);
      const emitido = new Date(Math.floor(Date.now() / 1000) * 1000);
      const expiraEm = new Date(
        emitido.getTime() + validadeSegundos * 1000,
      ).toISOString();
      const endereco = new URL(s3.endpoint);
      const segmentos = [s3.bucketName, ...chaveR2.split("/")].map(
        encodeURIComponent,
      );
      endereco.pathname = `${endereco.pathname.replace(/\/$/, "")}/${segmentos.join("/")}`;
      const urlUpload = yield* presign({
        method: "PUT",
        url: endereco.href,
        service: "s3",
        region: s3.region,
        accessKeyId: s3.accessKeyId,
        secretAccessKey: Redacted.make(s3.secretAccessKey),
        datetime: emitido
          .toISOString()
          .replaceAll(/[-:]/g, "")
          .replace(".000", ""),
        headers: cabecalhos,
        allHeaders: true,
        expiresIn: validadeSegundos,
      });
      return { urlUpload, expiraEm };
    }).pipe(Effect.mapError((causa) => new FalhaLinkMidia({ causa }))),

  assinarLeitura: (arquivo, validade) =>
    assinarLinkLeitura(origemLeitura, segredoLeitura, arquivo, validade),
});
