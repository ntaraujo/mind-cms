import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Data, Effect, Schema } from "effect";

const AMOSTRAS_POR_SEGUNDO = 24_000;
const QUADROS_POR_SEGUNDO = 25;

const marcasSchema = Schema.Struct({
  sha256Wav: Schema.String,
  sha256Texto: Schema.String,
  trechos: Schema.Array(
    Schema.Struct({
      inicioTexto: Schema.Finite,
      fimTexto: Schema.Finite,
      inicioAmostra: Schema.Finite,
      fimAmostra: Schema.Finite,
    }),
  ),
});

/** Falha ao ler o áudio ou as marcas de uma fala, com a causa original. */
export class FalhaLeituraNarracao extends Data.TaggedError(
  "FalhaLeituraNarracao",
)<{ readonly caminho: string; readonly cause: unknown }> {
  override readonly message = `${this.caminho}: leitura da narração falhou`;
}

/** Áudio, marcas ou trechos de uma fala fora do que a montagem exige. */
export class NarracaoInvalida extends Data.TaggedError("NarracaoInvalida")<{
  readonly caminho: string;
  readonly motivo:
    | "cabeçalho WAV inválido"
    | "bloco WAV incompleto"
    | "bloco WAV truncado"
    | "esperado WAV PCM16 mono de 24000 Hz"
    | "amostras WAV inválidas"
    | "formato ou amostras ausentes"
    | "amostras sem legenda devem ser silêncio digital"
    | "identidade ou texto de fala inválido"
    | "limites de trecho inválidos"
    | "trecho incompatível com WebVTT"
    | "trechos não cobrem o texto"
    | "duração excede precisão suportada"
    | "fala curta para legenda ou quadro"
    | "trecho inválido em milissegundos";
}> {
  override readonly message = `${this.caminho}: ${this.motivo}`;
}

/** A montagem recebeu um roteiro sem nenhuma fala. */
export class RoteiroSemFalas extends Data.TaggedError("RoteiroSemFalas") {
  override readonly message = "Roteiro sem falas";
}

const invalida = (caminho: string, motivo: NarracaoInvalida["motivo"]) =>
  Effect.fail(new NarracaoInvalida({ caminho, motivo }));

const lerArquivo = (caminho: string, sinal: AbortSignal) =>
  Effect.tryPromise({
    try: () => readFile(caminho, { signal: sinal }),
    catch: (causa) => new FalhaLeituraNarracao({ caminho, cause: causa }),
  });

const lerPcm = (arquivo: Buffer, caminho: string) =>
  Effect.gen(function* () {
    if (
      arquivo.length < 12 ||
      arquivo.toString("ascii", 0, 4) !== "RIFF" ||
      arquivo.toString("ascii", 8, 12) !== "WAVE" ||
      arquivo.readUInt32LE(4) + 8 !== arquivo.length
    ) {
      return yield* invalida(caminho, "cabeçalho WAV inválido");
    }

    let formato = false;
    let dados: Buffer | null = null;
    let posicao = 12;
    while (posicao < arquivo.length) {
      if (posicao + 8 > arquivo.length)
        return yield* invalida(caminho, "bloco WAV incompleto");
      const nome = arquivo.toString("ascii", posicao, posicao + 4);
      const tamanho = arquivo.readUInt32LE(posicao + 4);
      const inicio = posicao + 8;
      const fim = inicio + tamanho;
      if (fim + (tamanho % 2) > arquivo.length)
        return yield* invalida(caminho, "bloco WAV truncado");
      if (nome === "fmt ") {
        if (
          formato ||
          tamanho < 16 ||
          arquivo.readUInt16LE(inicio) !== 1 ||
          arquivo.readUInt16LE(inicio + 2) !== 1 ||
          arquivo.readUInt32LE(inicio + 4) !== AMOSTRAS_POR_SEGUNDO ||
          arquivo.readUInt32LE(inicio + 8) !== AMOSTRAS_POR_SEGUNDO * 2 ||
          arquivo.readUInt16LE(inicio + 12) !== 2 ||
          arquivo.readUInt16LE(inicio + 14) !== 16
        ) {
          return yield* invalida(
            caminho,
            "esperado WAV PCM16 mono de 24000 Hz",
          );
        }
        formato = true;
      }
      if (nome === "data") {
        if (dados !== null || tamanho === 0 || tamanho % 2 !== 0)
          return yield* invalida(caminho, "amostras WAV inválidas");
        dados = arquivo.subarray(inicio, fim);
      }
      posicao = fim + (tamanho % 2);
    }
    if (!formato || dados === null)
      return yield* invalida(caminho, "formato ou amostras ausentes");
    return dados;
  });

const exigirSilencio = (
  pcm: Buffer,
  inicio: number,
  fim: number,
  caminho: string,
) =>
  pcm.subarray(inicio * 2, fim * 2).some((byte) => byte !== 0)
    ? invalida(caminho, "amostras sem legenda devem ser silêncio digital")
    : Effect.void;

export const lerFala = (
  caminho: string,
  texto: string,
  falante: string | null,
  sinal: AbortSignal,
) =>
  Effect.gen(function* () {
    const arquivo = yield* lerArquivo(caminho, sinal);
    const caminhoMarcas = `${caminho.slice(0, -4)}.json`;
    const textoMarcas = yield* Effect.tryPromise({
      try: () =>
        readFile(caminhoMarcas, {
          encoding: "utf8",
          signal: sinal,
        }),
      catch: (causa) =>
        new FalhaLeituraNarracao({ caminho: caminhoMarcas, cause: causa }),
    });
    const marcasBrutas = yield* Effect.try({
      try: (): unknown => JSON.parse(textoMarcas),
      catch: (causa) =>
        new FalhaLeituraNarracao({ caminho: caminhoMarcas, cause: causa }),
    });
    const marcas = yield* Schema.decodeUnknownEffect(marcasSchema)(
      marcasBrutas,
      { onExcessProperty: "error" },
    ).pipe(
      Effect.mapError(
        (causa) =>
          new FalhaLeituraNarracao({ caminho: caminhoMarcas, cause: causa }),
      ),
    );
    const pcm = yield* lerPcm(arquivo, caminho);
    if (
      marcas.sha256Wav !== createHash("sha256").update(arquivo).digest("hex") ||
      marcas.sha256Texto !==
        createHash("sha256").update(texto, "utf8").digest("hex") ||
      texto.length === 0 ||
      /[\u0000\r\uD800-\uDFFF]/u.test(texto) ||
      marcas.trechos.length === 0
    )
      return yield* invalida(caminho, "identidade ou texto de fala inválido");
    const fronteiras = new Set(
      Array.from(
        new Intl.Segmenter("pt-BR", { granularity: "grapheme" }).segment(texto),
        ({ index }) => index,
      ),
    );
    fronteiras.add(texto.length);
    const fronteirasPalavras = new Set(
      Array.from(
        new Intl.Segmenter("pt-BR", { granularity: "word" }).segment(texto),
        ({ index }) => index,
      ),
    );
    fronteirasPalavras.add(texto.length);
    let fimTexto = 0;
    let fimAmostra = 0;
    for (const trecho of marcas.trechos) {
      const valores = [
        trecho.inicioTexto,
        trecho.fimTexto,
        trecho.inicioAmostra,
        trecho.fimAmostra,
      ];
      if (
        valores.some((valor) => !Number.isSafeInteger(valor)) ||
        trecho.inicioTexto !== fimTexto ||
        trecho.fimTexto <= trecho.inicioTexto ||
        !fronteiras.has(trecho.inicioTexto) ||
        !fronteiras.has(trecho.fimTexto) ||
        !fronteirasPalavras.has(trecho.fimTexto) ||
        (/[\p{L}\p{M}][-’']$/u.test(texto.slice(0, trecho.fimTexto)) &&
          /^[\p{L}\p{M}]/u.test(texto.slice(trecho.fimTexto))) ||
        (/[\p{L}\p{M}]$/u.test(texto.slice(0, trecho.fimTexto)) &&
          /^[-’'][\p{L}\p{M}]/u.test(texto.slice(trecho.fimTexto))) ||
        trecho.inicioAmostra < fimAmostra ||
        trecho.fimAmostra <= trecho.inicioAmostra ||
        trecho.fimAmostra > pcm.length / 2
      )
        return yield* invalida(caminho, "limites de trecho inválidos");
      yield* exigirSilencio(pcm, fimAmostra, trecho.inicioAmostra, caminho);
      const conteudo = texto.slice(trecho.inicioTexto, trecho.fimTexto);
      if (
        conteudo.trim().length === 0 ||
        conteudo.startsWith("\n") ||
        conteudo.endsWith("\n") ||
        /\n\s*\n/u.test(conteudo)
      )
        return yield* invalida(caminho, "trecho incompatível com WebVTT");
      fimTexto = trecho.fimTexto;
      fimAmostra = trecho.fimAmostra;
    }
    if (fimTexto !== texto.length)
      return yield* invalida(caminho, "trechos não cobrem o texto");
    yield* exigirSilencio(pcm, fimAmostra, pcm.length / 2, caminho);
    return {
      tipo: "fala" as const,
      caminho,
      texto,
      falante,
      pcm,
      trechos: marcas.trechos,
    };
  });

export const lerPausa = (caminho: string, sinal: AbortSignal) =>
  Effect.gen(function* () {
    const pcm = yield* lerPcm(yield* lerArquivo(caminho, sinal), caminho);
    yield* exigirSilencio(pcm, 0, pcm.length / 2, caminho);
    return { tipo: "pausa" as const, caminho, pcm };
  });

export type Fala = Effect.Success<ReturnType<typeof lerFala>>;
export type Pausa = Effect.Success<ReturnType<typeof lerPausa>>;

const formatarTempo = (milissegundos: number) => {
  const horas = Math.floor(milissegundos / 3_600_000);
  const minutos = Math.floor((milissegundos % 3_600_000) / 60_000);
  const segundos = Math.floor((milissegundos % 60_000) / 1_000);
  const milesimos = milissegundos % 1_000;
  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}.${String(milesimos).padStart(3, "0")}`;
};

const converterAmostras = (
  amostras: number,
  multiplicador: number,
  ajuste: number,
  caminho: string,
) => {
  const resultado =
    (BigInt(amostras) * BigInt(multiplicador) + BigInt(ajuste)) /
    BigInt(AMOSTRAS_POR_SEGUNDO);
  return resultado > BigInt(Number.MAX_SAFE_INTEGER)
    ? invalida(caminho, "duração excede precisão suportada")
    : Effect.succeed(Number(resultado));
};

/**
 * Junta as falas e pausas num só PCM, com a legenda e o intervalo de cada
 * segmento; cada intervalo leva o segmento que o originou.
 */
export const prepararNarracaoComPausas = <S extends Fala | Pausa>(
  falas: readonly S[],
) =>
  Effect.gen(function* () {
    if (falas.length === 0) return yield* Effect.fail(new RoteiroSemFalas());
    let amostras = 0;
    let quadros = 0;
    const partes: Buffer[] = [];
    const legendas = ["WEBVTT", ""];
    let ultimoFimMs = 0;
    const intervalos: {
      segmento: S;
      inicio: number;
      fim: number;
      inicioQuadro: number;
      fimQuadro: number;
    }[] = [];
    for (const segmento of falas) {
      const fala: Fala | Pausa = segmento;
      const pcm = fala.pcm;
      const inicio = amostras;
      amostras += pcm.length / 2;
      if (!Number.isSafeInteger(amostras))
        return yield* invalida(
          fala.caminho,
          "duração excede precisão suportada",
        );
      const inicioMs = yield* converterAmostras(
        inicio,
        1_000,
        AMOSTRAS_POR_SEGUNDO / 2,
        fala.caminho,
      );
      const fimMs = yield* converterAmostras(
        amostras,
        1_000,
        AMOSTRAS_POR_SEGUNDO / 2,
        fala.caminho,
      );
      const inicioQuadro = yield* converterAmostras(
        inicio,
        QUADROS_POR_SEGUNDO,
        AMOSTRAS_POR_SEGUNDO - 1,
        fala.caminho,
      );
      const fimQuadro = yield* converterAmostras(
        amostras,
        QUADROS_POR_SEGUNDO,
        AMOSTRAS_POR_SEGUNDO - 1,
        fala.caminho,
      );
      if (inicioMs === fimMs || inicioQuadro === fimQuadro)
        return yield* invalida(
          fala.caminho,
          "fala curta para legenda ou quadro",
        );
      partes.push(pcm);
      if (fala.tipo === "fala") {
        for (const trecho of fala.trechos) {
          const inicioCue = yield* converterAmostras(
            inicio + trecho.inicioAmostra,
            1_000,
            AMOSTRAS_POR_SEGUNDO / 2,
            fala.caminho,
          );
          const fimCue = yield* converterAmostras(
            inicio + trecho.fimAmostra,
            1_000,
            AMOSTRAS_POR_SEGUNDO / 2,
            fala.caminho,
          );
          if (inicioCue < ultimoFimMs || inicioCue >= fimCue)
            return yield* invalida(
              fala.caminho,
              "trecho inválido em milissegundos",
            );
          const textoCue = fala.texto.slice(
            trecho.inicioTexto,
            trecho.fimTexto,
          );
          const conteudo =
            fala.falante === null ? textoCue : `${fala.falante}: ${textoCue}`;
          legendas.push(
            `${formatarTempo(inicioCue)} --> ${formatarTempo(fimCue)}`,
            conteudo
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;"),
            "",
          );
          ultimoFimMs = fimCue;
        }
      }
      quadros = fimQuadro;
      intervalos.push({
        segmento,
        inicio,
        fim: amostras,
        inicioQuadro,
        fimQuadro,
      });
    }
    return {
      pcm: Buffer.concat(partes),
      intervalos,
      vtt: legendas.join("\n"),
      amostras,
      quadros,
    };
  });

export const prepararNarracao = <S extends Fala>(falas: readonly S[]) =>
  prepararNarracaoComPausas(falas);
