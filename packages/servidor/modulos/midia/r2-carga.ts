import { presign } from "@distilled.cloud/aws4signer";
import { Effect, Redacted } from "effect";

import type { decodificarCredenciaisR2 } from "./r2";
import {
  FalhaR2,
  LegendaAlterada,
  LegendaInvalida,
  MidiaNaoEncontrada,
  type ArmazenamentoMidia,
} from "./servico";

type CredenciaisCarga = Effect.Success<
  ReturnType<typeof decodificarCredenciaisR2>
>;

export const assinarRequisicaoCarga = (
  s3: CredenciaisCarga,
  chaveR2: string,
  method: "HEAD" | "GET" | "PUT",
  headers: Record<string, string>,
) =>
  Effect.try(() => {
    const endereco = new URL(s3.endpoint);
    const segmentos = [s3.bucketName, ...chaveR2.split("/")].map(
      encodeURIComponent,
    );
    endereco.pathname = `${endereco.pathname.replace(/\/$/, "")}/${segmentos.join("/")}`;
    const emitido = new Date(Math.floor(Date.now() / 1000) * 1000);
    return presign({
      method,
      url: endereco.href,
      service: "s3",
      region: s3.region,
      accessKeyId: s3.accessKeyId,
      secretAccessKey: Redacted.make(s3.secretAccessKey),
      datetime: emitido
        .toISOString()
        .replaceAll(/[-:]/g, "")
        .replace(".000", ""),
      headers,
      allHeaders: true,
      expiresIn: 60,
    });
  }).pipe(Effect.flatten);

const requisitar = (
  credenciaisUpload: CredenciaisCarga,
  chaveR2: string,
  method: "HEAD" | "GET",
  headers: Record<string, string>,
) =>
  Effect.gen(function* () {
    const operacao = method === "HEAD" ? "inspecionar" : "lerLegenda";
    const url = yield* assinarRequisicaoCarga(
      credenciaisUpload,
      chaveR2,
      method,
      headers,
    ).pipe(
      Effect.mapError(
        (causa) =>
          new FalhaR2({
            operacao,
            detalhe: { origem: "assinatura", causa: Redacted.make(causa) },
          }),
      ),
    );
    return yield* Effect.tryPromise({
      try: (signal) =>
        fetch(url, { method, headers, signal, redirect: "error" }),
      catch: (causa) =>
        new FalhaR2({
          operacao,
          detalhe: { origem: "armazenamento", causa: Redacted.make(causa) },
        }),
    });
  });

export const criarArmazenamentoR2Carga = (
  credenciaisUpload: CredenciaisCarga,
): Pick<ArmazenamentoMidia, "inspecionar" | "lerLegenda"> => ({
  inspecionar: (chaveR2) =>
    Effect.gen(function* () {
      const resposta = yield* requisitar(
        credenciaisUpload,
        chaveR2,
        "HEAD",
        {},
      );
      if (resposta.status === 404) return null;
      if (!resposta.ok)
        return yield* new FalhaR2({
          operacao: "inspecionar",
          detalhe: {
            origem: "resposta",
            causa: Redacted.make(new Error(`R2 HEAD: ${resposta.status}`)),
          },
        });
      const tamanho = resposta.headers.get("content-length");
      const etag = resposta.headers.get("etag");
      const contentType = resposta.headers.get("content-type");
      if (
        tamanho === null ||
        !/^\d+$/.test(tamanho) ||
        !Number.isSafeInteger(Number(tamanho)) ||
        etag === null ||
        !/^"[^"]+"$/.test(etag)
      )
        return yield* new FalhaR2({
          operacao: "inspecionar",
          detalhe: {
            origem: "metadados",
            causa: Redacted.make(new Error("Metadados R2 inválidos")),
          },
        });
      return {
        tamanho: Number(tamanho),
        etag: etag.slice(1, -1),
        contentType: contentType === null ? undefined : contentType,
      };
    }).pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError((causa) =>
        causa instanceof FalhaR2
          ? causa
          : new FalhaR2({
              operacao: "inspecionar",
              detalhe: { origem: "prazo", causa: Redacted.make(causa) },
            }),
      ),
    ),
  lerLegenda: (arquivo) =>
    Effect.gen(function* () {
      const resposta = yield* requisitar(
        credenciaisUpload,
        arquivo.chaveR2,
        "GET",
        { "if-match": `"${arquivo.etag}"` },
      );
      if (resposta.status === 404) return yield* new MidiaNaoEncontrada();
      if (resposta.status === 412) return yield* new LegendaAlterada();
      if (!resposta.ok)
        return yield* new FalhaR2({
          operacao: "lerLegenda",
          detalhe: {
            origem: "resposta",
            causa: Redacted.make(new Error(`R2 GET: ${resposta.status}`)),
          },
        });
      if (
        resposta.headers
          .get("content-type")
          ?.split(";")[0]
          ?.trim()
          .toLowerCase() !== "text/vtt"
      )
        return yield* new LegendaInvalida();
      return yield* Effect.tryPromise({
        try: () => resposta.text(),
        catch: (causa) =>
          new FalhaR2({
            operacao: "lerLegenda",
            detalhe: { origem: "corpo", causa: Redacted.make(causa) },
          }),
      });
    }).pipe(Effect.timeout("10 seconds")),
});
