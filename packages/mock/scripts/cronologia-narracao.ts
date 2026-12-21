const AMOSTRAS_POR_SEGUNDO = 24_000;
const QUADROS_POR_SEGUNDO = 25;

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
  falas: readonly { texto: string | null; caminho: string; arquivo: Buffer }[],
) => {
  if (falas.length === 0) throw new Error("Roteiro sem falas");
  let amostras = 0;
  const partes: Buffer[] = [];
  const legendas = ["WEBVTT", ""];
  const intervalos = falas.map((fala) => {
    if (
      fala.texto !== null &&
      (fala.texto.length === 0 ||
        /[\u0000\r\uD800-\uDFFF]/u.test(fala.texto) ||
        fala.texto.startsWith("\n") ||
        fala.texto.endsWith("\n") ||
        fala.texto.includes("\n\n"))
    )
      throw new Error(`${fala.caminho}: texto incompatível com WebVTT literal`);
    const pcm = lerPcm(fala.arquivo, fala.caminho);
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
    if (fala.texto !== null)
      legendas.push(
        `${formatarTempo(inicioMs)} --> ${formatarTempo(fimMs)}`,
        fala.texto
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;"),
        "",
      );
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
  falas: readonly { texto: string; caminho: string; arquivo: Buffer }[],
) => prepararNarracaoComPausas(falas);
