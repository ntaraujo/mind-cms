import { tipoMidiaSchema } from "@mind/contrato";
import { Data, Effect, Redacted, Schema } from "effect";

import { FalhaLinkMidia, FalhaR2, type MidiaLeitura } from "./servico";

export const caminhoLeituraMidia = "/midia/arquivo";

const linkLeitura = Schema.fromJsonString(
  Schema.Struct({
    arquivo: Schema.Struct({
      chaveR2: Schema.String,
      etag: Schema.String,
      tipo: Schema.Literals(tipoMidiaSchema.options),
      tamanhoBytes: Schema.Int,
    }),
    expiraEm: Schema.Int,
  }),
);

class LinkMidiaInvalido extends Data.TaggedError("LinkMidiaInvalido") {}
class FaixaMidiaInvalida extends Data.TaggedError("FaixaMidiaInvalida") {}
class SegredoMidiaInvalido extends Data.TaggedError("SegredoMidiaInvalido") {}
class FalhaImagemMidia extends Data.TaggedError("FalhaImagemMidia")<{
  readonly causa: unknown;
}> {}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const base64Url = {
  alphabet: "base64url",
  omitPadding: true,
} satisfies NonNullable<Parameters<Uint8Array["toBase64"]>[0]>;

const chaveHmac = (segredo: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const material = encoder.encode(Redacted.value(segredo));
    if (material.byteLength < 32) {
      return yield* new SegredoMidiaInvalido();
    }
    return yield* Effect.tryPromise(() =>
      crypto.subtle.importKey(
        "raw",
        material,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"],
      ),
    );
  });

const mensagem = (conteudo: string) =>
  encoder.encode(`mind-midia-leitura:v1:${conteudo}`);

export const assinarLinkLeitura = (
  origem: string,
  segredo: Redacted.Redacted<string>,
  arquivo: MidiaLeitura,
  validadeSegundos: number,
) =>
  Effect.gen(function* () {
    const chave = yield* chaveHmac(segredo);
    const expiraEm = Date.now() + validadeSegundos * 1000;
    const json = yield* Schema.encodeEffect(linkLeitura)({ arquivo, expiraEm });
    const conteudo = encoder.encode(json).toBase64(base64Url);
    const assinatura = yield* Effect.tryPromise(() =>
      crypto.subtle.sign("HMAC", chave, mensagem(conteudo)),
    );
    const url = yield* Effect.try(() => new URL(caminhoLeituraMidia, origem));
    url.searchParams.set("arquivo", conteudo);
    url.searchParams.set(
      "assinatura",
      new Uint8Array(assinatura).toBase64(base64Url),
    );
    return { urlLeitura: url.href, expiraEm: new Date(expiraEm).toISOString() };
  }).pipe(Effect.mapError((causa) => new FalhaLinkMidia({ causa })));

const verificarLink = (url: URL, segredo: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const conteudo = url.searchParams.get("arquivo");
    const assinatura = url.searchParams.get("assinatura");
    if (conteudo === null || assinatura === null) {
      return yield* new LinkMidiaInvalido();
    }
    const digest = yield* Effect.try(() =>
      Uint8Array.fromBase64(assinatura, base64Url),
    ).pipe(Effect.mapError(() => new LinkMidiaInvalido()));
    const chave = yield* chaveHmac(segredo);
    const valida = yield* Effect.tryPromise(() =>
      crypto.subtle.verify("HMAC", chave, digest, mensagem(conteudo)),
    );
    if (!valida) {
      return yield* new LinkMidiaInvalido();
    }
    // Conteúdo já assinado por nós: falhar aqui é falha interna, com a causa.
    const json = yield* Effect.try(() =>
      decoder.decode(Uint8Array.fromBase64(conteudo, base64Url)),
    );
    const dados = yield* Schema.decodeUnknownEffect(linkLeitura)(json);
    if (dados.expiraEm <= Date.now()) {
      return yield* new LinkMidiaInvalido();
    }
    return dados.arquivo;
  });

const cabecalhosPrivados = () =>
  new Headers({
    "cache-control": "private, no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
  });

const respostaVazia = (status: number, extras?: Headers) => {
  const headers = cabecalhosPrivados();
  extras?.forEach((valor, nome) => headers.set(nome, valor));
  return new Response(null, { status, headers });
};

// R2 recebe a faixa em bytes já delimitada pelo tamanho do objeto confirmado.
const delimitarFaixa = (range: string | null, tamanho: number) => {
  if (range === null) {
    return Effect.succeed(null);
  }
  const [, primeiro, ultimo] = /^bytes=(\d*)-(\d*)$/i.exec(range) ?? [];
  if (
    primeiro === undefined ||
    ultimo === undefined ||
    (primeiro === "" && ultimo === "") ||
    tamanho === 0
  ) {
    return Effect.fail(new FaixaMidiaInvalida());
  }
  const limite = BigInt(tamanho);
  const inicio = primeiro === "" ? limite - BigInt(ultimo) : BigInt(primeiro);
  const fim = primeiro === "" || ultimo === "" ? limite - 1n : BigInt(ultimo);
  if (fim < inicio || inicio >= limite) {
    return Effect.fail(new FaixaMidiaInvalida());
  }
  return Effect.succeed({
    inicio: Number(inicio < 0n ? 0n : inicio),
    fim: Number(fim >= limite ? limite - 1n : fim),
  });
};
const buscarObjeto = (
  bucket: R2Bucket,
  arquivo: MidiaLeitura,
  range: string | null,
) =>
  Effect.tryPromise({
    try: () =>
      bucket.get(arquivo.chaveR2, {
        onlyIf: { etagMatches: arquivo.etag },
        ...(range === null ? {} : { range: new Headers({ range }) }),
      }),
    catch: (causa) =>
      new FalhaR2({
        operacao: "entregar",
        detalhe: { origem: "armazenamento", causa: Redacted.make(causa) },
      }),
  }).pipe(Effect.timeout("10 seconds"));

const servirArquivo = (
  arquivo: MidiaLeitura,
  request: Request,
  bucket: R2Bucket,
  imagens: ImagesBinding,
) =>
  Effect.gen(function* () {
    const faixa = yield* delimitarFaixa(
      arquivo.tipo === "video" ? request.headers.get("range") : null,
      arquivo.tamanhoBytes,
    );
    const objeto = yield* buscarObjeto(
      bucket,
      arquivo,
      faixa === null ? null : `bytes=${faixa.inicio}-${faixa.fim}`,
    );
    if (objeto === null || !("body" in objeto)) {
      return respostaVazia(404);
    }

    const headers = cabecalhosPrivados();
    if (arquivo.tipo === "imagem") {
      const imagem = yield* Effect.tryPromise({
        try: () =>
          imagens
            .input(objeto.body)
            .transform({ width: 1600, fit: "scale-down" })
            .output({ format: "image/webp" }),
        catch: (causa) => new FalhaImagemMidia({ causa }),
      }).pipe(Effect.timeout("10 seconds"));
      headers.set("content-type", "image/webp");
      return new Response(imagem.response().body, { headers });
    }

    if (arquivo.tipo === "video") {
      headers.set("content-type", "video/mp4");
      headers.set("accept-ranges", "bytes");
      if (faixa !== null) {
        const intervalo = objeto.range;
        const comprimento = faixa.fim - faixa.inicio + 1;
        if (
          intervalo === undefined ||
          !("offset" in intervalo) ||
          intervalo.offset !== faixa.inicio ||
          intervalo.length !== comprimento
        ) {
          return yield* new FalhaR2({
            operacao: "entregar",
            detalhe: {
              origem: "resposta",
              causa: Redacted.make(
                new Error("R2 não retornou a faixa solicitada"),
              ),
            },
          });
        }
        headers.set(
          "content-range",
          `bytes ${faixa.inicio}-${faixa.fim}/${objeto.size}`,
        );
        headers.set("content-length", String(comprimento));
        return new Response(objeto.body, { status: 206, headers });
      }
    } else if (
      arquivo.tipo === "transcricao" &&
      objeto.httpMetadata?.contentType?.split(";")[0]?.trim().toLowerCase() ===
        "text/vtt"
    ) {
      headers.set("content-type", "text/vtt; charset=utf-8");
    } else {
      headers.set("content-type", "application/octet-stream");
      headers.set("content-disposition", "attachment");
    }
    headers.set("content-length", String(objeto.size));
    return new Response(objeto.body, { headers });
  }).pipe(
    Effect.catchTag("FaixaMidiaInvalida", () =>
      Effect.succeed(
        respostaVazia(
          416,
          new Headers({
            "content-range": `bytes */${arquivo.tamanhoBytes}`,
          }),
        ),
      ),
    ),
  );

export const entregarMidia = (
  request: Request,
  url: URL,
  bucket: R2Bucket,
  imagens: ImagesBinding,
  segredo: Redacted.Redacted<string>,
) => {
  if (request.method !== "GET") {
    return Effect.succeed(respostaVazia(405, new Headers({ allow: "GET" })));
  }
  return verificarLink(url, segredo).pipe(
    Effect.flatMap((arquivo) =>
      servirArquivo(arquivo, request, bucket, imagens),
    ),
    Effect.catchTag("LinkMidiaInvalido", () =>
      Effect.succeed(respostaVazia(404)),
    ),
  );
};
