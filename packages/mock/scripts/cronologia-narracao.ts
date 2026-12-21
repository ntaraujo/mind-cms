import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Schema } from "effect";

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

const lerPcm = (arquivo: Buffer, caminho: string) => {
  if (
    arquivo.length < 12 ||
    arquivo.toString("ascii", 0, 4) !== "RIFF" ||
    arquivo.toString("ascii", 8, 12) !== "WAVE" ||
    arquivo.readUInt32LE(4) + 8 !== arquivo.length
  ) {
    throw new Error(`${caminho}: cabeçalho WAV inválido`);
  }

  let formato = false;
  let dados: Buffer | null = null;
  let posicao = 12;
  while (posicao < arquivo.length) {
    if (posicao + 8 > arquivo.length)
      throw new Error(`${caminho}: bloco WAV incompleto`);
    const nome = arquivo.toString("ascii", posicao, posicao + 4);
    const tamanho = arquivo.readUInt32LE(posicao + 4);
    const inicio = posicao + 8;
    const fim = inicio + tamanho;
    if (fim + (tamanho % 2) > arquivo.length)
      throw new Error(`${caminho}: bloco WAV truncado`);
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
        throw new Error(`${caminho}: esperado WAV PCM16 mono de 24000 Hz`);
      }
      formato = true;
    }
    if (nome === "data") {
      if (dados !== null || tamanho === 0 || tamanho % 2 !== 0)
        throw new Error(`${caminho}: amostras WAV inválidas`);
      dados = arquivo.subarray(inicio, fim);
    }
    posicao = fim + (tamanho % 2);
  }
  if (!formato || dados === null)
    throw new Error(`${caminho}: formato ou amostras ausentes`);
  return dados;
};

const exigirSilencio = (
  pcm: Buffer,
  inicio: number,
  fim: number,
  caminho: string,
) => {
  if (pcm.subarray(inicio * 2, fim * 2).some((byte) => byte !== 0))
    throw new Error(
      `${caminho}: amostras sem legenda devem ser silêncio digital`,
    );
};

export const lerFala = async (
  caminho: string,
  texto: string,
  falante: string | null,
  sinal: AbortSignal,
) => {
  const arquivo = await readFile(caminho, { signal: sinal });
  const marcas = Schema.decodeUnknownSync(marcasSchema)(
    JSON.parse(
      await readFile(`${caminho.slice(0, -4)}.json`, {
        encoding: "utf8",
        signal: sinal,
      }),
    ),
    { onExcessProperty: "error" },
  );
  const pcm = lerPcm(arquivo, caminho);
  if (
    marcas.sha256Wav !== createHash("sha256").update(arquivo).digest("hex") ||
    marcas.sha256Texto !==
      createHash("sha256").update(texto, "utf8").digest("hex") ||
    texto.length === 0 ||
    /[\u0000\r\uD800-\uDFFF]/u.test(texto) ||
    marcas.trechos.length === 0
  )
    throw new Error(`${caminho}: identidade ou texto de fala inválido`);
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
      throw new Error(`${caminho}: limites de trecho inválidos`);
    exigirSilencio(pcm, fimAmostra, trecho.inicioAmostra, caminho);
    const conteudo = texto.slice(trecho.inicioTexto, trecho.fimTexto);
    if (
      conteudo.trim().length === 0 ||
      conteudo.startsWith("\n") ||
      conteudo.endsWith("\n") ||
      /\n\s*\n/u.test(conteudo)
    )
      throw new Error(`${caminho}: trecho incompatível com WebVTT`);
    fimTexto = trecho.fimTexto;
    fimAmostra = trecho.fimAmostra;
  }
  if (fimTexto !== texto.length)
    throw new Error(`${caminho}: trechos não cobrem o texto`);
  exigirSilencio(pcm, fimAmostra, pcm.length / 2, caminho);
  return {
    tipo: "fala" as const,
    caminho,
    texto,
    falante,
    pcm,
    trechos: marcas.trechos,
  };
};

export const lerPausa = async (caminho: string, sinal: AbortSignal) => {
  const pcm = lerPcm(await readFile(caminho, { signal: sinal }), caminho);
  exigirSilencio(pcm, 0, pcm.length / 2, caminho);
  return { tipo: "pausa" as const, caminho, pcm };
};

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
  if (resultado > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error(`${caminho}: duração excede precisão suportada`);
  return Number(resultado);
};

export const prepararNarracaoComPausas = (
  falas: readonly (
    Awaited<ReturnType<typeof lerFala>> | Awaited<ReturnType<typeof lerPausa>>
  )[],
) => {
  if (falas.length === 0) throw new Error("Roteiro sem falas");
  let amostras = 0;
  const partes: Buffer[] = [];
  const legendas = ["WEBVTT", ""];
  let ultimoFimMs = 0;
  const intervalos = falas.map((fala) => {
    const pcm = fala.pcm;
    const inicio = amostras;
    amostras += pcm.length / 2;
    if (!Number.isSafeInteger(amostras))
      throw new Error(`${fala.caminho}: duração excede precisão suportada`);
    const inicioMs = converterAmostras(
      inicio,
      1_000,
      AMOSTRAS_POR_SEGUNDO / 2,
      fala.caminho,
    );
    const fimMs = converterAmostras(
      amostras,
      1_000,
      AMOSTRAS_POR_SEGUNDO / 2,
      fala.caminho,
    );
    const inicioQuadro = converterAmostras(
      inicio,
      QUADROS_POR_SEGUNDO,
      AMOSTRAS_POR_SEGUNDO - 1,
      fala.caminho,
    );
    const fimQuadro = converterAmostras(
      amostras,
      QUADROS_POR_SEGUNDO,
      AMOSTRAS_POR_SEGUNDO - 1,
      fala.caminho,
    );
    if (inicioMs === fimMs || inicioQuadro === fimQuadro)
      throw new Error(`${fala.caminho}: fala curta para legenda ou quadro`);
    partes.push(pcm);
    if (fala.tipo === "fala") {
      for (const trecho of fala.trechos) {
        const inicioCue = converterAmostras(
          inicio + trecho.inicioAmostra,
          1_000,
          AMOSTRAS_POR_SEGUNDO / 2,
          fala.caminho,
        );
        const fimCue = converterAmostras(
          inicio + trecho.fimAmostra,
          1_000,
          AMOSTRAS_POR_SEGUNDO / 2,
          fala.caminho,
        );
        if (inicioCue < ultimoFimMs || inicioCue >= fimCue)
          throw new Error(`${fala.caminho}: trecho inválido em milissegundos`);
        const textoCue = fala.texto.slice(trecho.inicioTexto, trecho.fimTexto);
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
    return { inicio, fim: amostras, inicioQuadro, fimQuadro };
  });
  return {
    pcm: Buffer.concat(partes),
    intervalos,
    vtt: legendas.join("\n"),
    amostras,
  };
};

export const prepararNarracao = (
  falas: readonly Awaited<ReturnType<typeof lerFala>>[],
) => prepararNarracaoComPausas(falas);
