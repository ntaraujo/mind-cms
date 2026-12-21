import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { Schema } from "effect";

import {
  lerFala,
  lerPausa,
  prepararNarracaoComPausas,
} from "./cronologia-narracao";

const [
  falasArquivo,
  textoAprovado,
  planoArquivo,
  pastaWav,
  fonte,
  nomeVideo,
  nomeLegenda,
  saida,
  prazoTexto,
  ...extras
] = Bun.argv.slice(2);
if (
  falasArquivo === undefined ||
  textoAprovado === undefined ||
  planoArquivo === undefined ||
  pastaWav === undefined ||
  fonte === undefined ||
  nomeVideo === undefined ||
  nomeLegenda === undefined ||
  saida === undefined ||
  prazoTexto === undefined ||
  extras.length > 0
) {
  throw new Error(
    "Uso: gerar-gravacao.ts <falas.json> <texto-aprovado.md> <plano.json> <pasta-wav> <fonte.ttf> <nome.mp4> <nome.vtt> <pasta-saída-nova> <prazo-ms>",
  );
}
const prazo = Number(prazoTexto);
if (!Number.isInteger(prazo) || prazo < 1 || prazo > 2_147_483_647)
  throw new Error("Prazo deve ser inteiro em milissegundos");
const interrupcao = new AbortController();
const prazoSinal = AbortSignal.timeout(prazo);
const sinal = AbortSignal.any([prazoSinal, interrupcao.signal]);
const limite = Date.now() + prazo;
let publicando = false;
for (const nome of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"] as const) {
  process.on(nome, () => {
    if (publicando) {
      console.error(
        `${nome} recebido durante a publicação; aguardando resultado.`,
      );
    } else {
      interrupcao.abort(new Error(`Interrompido por ${nome}`));
    }
  });
}
const verificarPrazo = () => {
  sinal.throwIfAborted();
  if (Date.now() >= limite) throw new Error("Prazo da gravação excedido");
};
const nomeLocal = (nome: string) =>
  nome.length > 0 &&
  nome !== "." &&
  nome !== ".." &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(nome);
if (
  !nomeLocal(nomeVideo) ||
  !nomeVideo.toLowerCase().endsWith(".mp4") ||
  !nomeLocal(nomeLegenda) ||
  !nomeLegenda.toLowerCase().endsWith(".vtt")
)
  throw new Error("Os nomes de saída devem ser arquivos MP4 e VTT locais");

const manifestoSchema = Schema.Struct({
  sha256_fonte: Schema.String,
  falas: Schema.Array(
    Schema.Struct({
      indice: Schema.Finite,
      wav: Schema.String,
      falante: Schema.String,
      papel: Schema.String,
      rotulo_original: Schema.String,
      linha: Schema.Finite,
      texto: Schema.String,
    }),
  ),
  orientacoes_producao: Schema.Array(
    Schema.Struct({ linha: Schema.Finite, texto_original: Schema.String }),
  ),
});
const planoSchema = Schema.Struct({
  destaque: Schema.String,
  orientacoes: Schema.Array(
    Schema.Struct({
      linha: Schema.Finite,
      aposIndice: Schema.Finite,
      cenas: Schema.Array(
        Schema.Struct({ wav: Schema.String, texto: Schema.String }),
      ),
    }),
  ),
});
const manifesto = Schema.decodeUnknownSync(manifestoSchema)(
  JSON.parse(await readFile(falasArquivo, { encoding: "utf8", signal: sinal })),
);
const plano = Schema.decodeUnknownSync(planoSchema)(
  JSON.parse(await readFile(planoArquivo, { encoding: "utf8", signal: sinal })),
  { onExcessProperty: "error" },
);
const conteudo = await readFile(textoAprovado, { signal: sinal });
if (
  createHash("sha256").update(conteudo).digest("hex") !== manifesto.sha256_fonte
)
  throw new Error("Texto aprovado diverge do manifesto de falas");
if (
  manifesto.falas.length !== 43 ||
  manifesto.orientacoes_producao.length !== 8
)
  throw new Error("Manifesto deve conter 43 falas e oito orientações");
const linhasFonte = conteudo.toString("utf8").split(/\r?\n/);
const introducaoPerguntas = manifesto.falas[34];
if (introducaoPerguntas === undefined)
  throw new Error("Introdução das perguntas ausente");
let linhaAnterior = 0;
const papeis = new Map<string, string>();
for (const [posicao, fala] of manifesto.falas.entries()) {
  const linhaFonte = linhasFonte[fala.linha - 1];
  if (
    fala.indice !== posicao + 1 ||
    fala.wav !== `${String(fala.indice).padStart(4, "0")}.wav` ||
    fala.falante.trim().length === 0 ||
    fala.texto.trim().length === 0 ||
    /\r|\n\s*\n/.test(fala.texto) ||
    !Number.isInteger(fala.linha) ||
    fala.linha <= linhaAnterior ||
    linhaFonte === undefined
  )
    throw new Error(`Fala ${posicao + 1} inválida`);
  const numerada = fala.indice >= 36 && fala.indice <= 39;
  if (numerada) {
    const prefixo = `${fala.indice - 35}. `;
    if (
      !linhaFonte.startsWith(prefixo) ||
      linhaFonte.slice(prefixo.length) !== fala.texto ||
      fala.falante !== introducaoPerguntas.falante ||
      fala.papel !== introducaoPerguntas.papel ||
      fala.rotulo_original !== introducaoPerguntas.rotulo_original
    )
      throw new Error(`Fala ${fala.indice} diverge do texto aprovado`);
  } else {
    const correspondencia = /^\*\*([^*]+):\*\* (.+)$/.exec(linhaFonte);
    if (correspondencia === null)
      throw new Error(`Fala ${fala.indice} sem rótulo ou texto válido`);
    const rotulo = correspondencia[1];
    const texto = correspondencia[2];
    if (
      rotulo === undefined ||
      texto === undefined ||
      rotulo !== fala.rotulo_original ||
      texto !== fala.texto
    )
      throw new Error(`Fala ${fala.indice} diverge do texto aprovado`);
    const partes = rotulo.split(" — ");
    if (partes.length === 2) {
      const [papel, pessoa] = partes;
      if (
        papel === undefined ||
        pessoa === undefined ||
        pessoa !== fala.falante ||
        papel.toLowerCase() !== fala.papel ||
        (papeis.has(pessoa) && papeis.get(pessoa) !== fala.papel)
      )
        throw new Error(`Identidade da fala ${fala.indice} divergente`);
      papeis.set(pessoa, fala.papel);
    } else if (
      partes.length !== 1 ||
      rotulo !== fala.falante ||
      papeis.get(rotulo) !== fala.papel
    ) {
      throw new Error(`Identidade da fala ${fala.indice} divergente`);
    }
  }
  linhaAnterior = fala.linha;
}
for (const orientacao of manifesto.orientacoes_producao) {
  const linhaFonte = linhasFonte[orientacao.linha - 1];
  const prefixo = "**Produção:** ";
  if (
    linhaFonte === undefined ||
    !linhaFonte.startsWith(prefixo) ||
    linhaFonte.slice(prefixo.length) !== orientacao.texto_original
  )
    throw new Error(`Orientação ${orientacao.linha} diverge do texto aprovado`);
}
const orientacoes = new Map(
  manifesto.orientacoes_producao.map((orientacao) => [
    orientacao.linha,
    orientacao,
  ]),
);
const itensPlano = new Map(plano.orientacoes.map((item) => [item.linha, item]));
if (
  orientacoes.size !== 8 ||
  plano.orientacoes.length !== 8 ||
  itensPlano.size !== 8
)
  throw new Error(
    "Plano deve identificar cada uma das oito orientações uma vez",
  );
const fala38 = manifesto.falas[37];
const fala39 = manifesto.falas[38];
if (fala38 === undefined || fala39 === undefined)
  throw new Error("Perguntas finais ausentes");
if (
  !plano.destaque.includes(fala38.texto) ||
  !plano.destaque.includes(fala39.texto)
)
  throw new Error("Destaque deve conter as perguntas 38 e 39");
let numeroPausa = 0;
let posicaoAnterior = 0;
for (const item of plano.orientacoes) {
  if (!orientacoes.has(item.linha) || item.cenas.length === 0)
    throw new Error(`Orientação ${item.linha} ausente ou sem cenas`);
  const falaAnterior = manifesto.falas
    .filter((fala) => fala.linha < item.linha)
    .at(-1);
  if (falaAnterior === undefined)
    throw new Error(`Orientação ${item.linha} sem posição`);
  if (
    item.aposIndice !== falaAnterior.indice ||
    item.aposIndice <= posicaoAnterior
  )
    throw new Error(`Orientação ${item.linha}: posição incorreta`);
  posicaoAnterior = item.aposIndice;
  const quantidade = item.linha === 68 || item.linha === 119 ? 2 : 1;
  if (item.cenas.length !== quantidade)
    throw new Error(`Orientação ${item.linha}: quantidade de pausas inválida`);
  if (quantidade === 2) {
    const primeira = item.cenas[0];
    const segunda = item.cenas[1];
    if (primeira === undefined || segunda === undefined)
      throw new Error(`Orientação ${item.linha}: cenas ausentes`);
    if (primeira.texto !== segunda.texto)
      throw new Error(`Orientação ${item.linha}: telas devem coincidir`);
  }
  for (const cena of item.cenas) {
    numeroPausa += 1;
    if (
      !nomeLocal(cena.wav) ||
      cena.wav !== `pausa-${String(numeroPausa).padStart(2, "0")}.wav` ||
      cena.texto.trim().length === 0
    )
      throw new Error(`Orientação ${item.linha}: cena inválida`);
    if (
      item.linha === 119 &&
      manifesto.falas
        .slice(35, 39)
        .some((pergunta) => !cena.texto.includes(pergunta.texto))
    )
      throw new Error("Orientação 119 deve apresentar as quatro perguntas");
  }
}
if (numeroPausa !== 10) throw new Error("Plano deve conter dez pausas");
const segmentos = [];
for (const fala of manifesto.falas) {
  const caminho = join(pastaWav, fala.wav);
  segmentos.push({
    ...(await lerFala(caminho, fala.texto, fala.falante, sinal)),
    tela:
      fala.indice === 40 || fala.indice === 41
        ? `${fala.falante}\n${plano.destaque}`
        : fala.falante,
    destaque: fala.indice === 40 || fala.indice === 41,
  });
  for (const item of plano.orientacoes) {
    if (item.aposIndice !== fala.indice) continue;
    for (const cena of item.cenas) {
      const caminhoCena = join(pastaWav, cena.wav);
      segmentos.push({
        ...(await lerPausa(caminhoCena, sinal)),
        tela: cena.texto,
        destaque: false,
      });
    }
  }
}
verificarPrazo();
const narracao = prepararNarracaoComPausas(segmentos);

const destino = resolve(saida);
if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
const preparacao = await mkdtemp(
  join(dirname(destino), `.${basename(destino)}-`),
);
const lote = join(preparacao, "lote");
const trabalho = join(preparacao, "trabalho");
await mkdir(lote);
await mkdir(trabalho);
await writeFile(
  join(trabalho, "fonte.ttf"),
  await readFile(fonte, { signal: sinal }),
  {
    signal: sinal,
  },
);
const pcm = join(trabalho, "audio.pcm");
await writeFile(pcm, narracao.pcm, { signal: sinal });
const filtros: string[] = [];
const quebrarTela = (texto: string) => {
  const linhas: string[] = [];
  for (const paragrafo of texto.split("\n")) {
    let linha = "";
    for (const palavra of paragrafo.split(/\s+/)) {
      if (palavra.length > 48)
        throw new Error("Palavra longa demais para tela");
      if (linha.length > 0 && linha.length + palavra.length + 1 > 48) {
        linhas.push(linha);
        linha = palavra;
      } else {
        linha = linha.length === 0 ? palavra : `${linha} ${palavra}`;
      }
    }
    linhas.push(linha);
  }
  if (linhas.length > 12) throw new Error("Texto longo demais para tela");
  return linhas.join("\n");
};
for (const [indice, intervalo] of narracao.intervalos.entries()) {
  const segmento = segmentos[indice];
  if (segmento === undefined) throw new Error(`Segmento ${indice + 1} ausente`);
  const nome = `tela-${indice}.txt`;
  await writeFile(join(trabalho, nome), quebrarTela(segmento.tela), {
    signal: sinal,
  });
  if (segmento.destaque)
    filtros.push(
      `drawbox=x=80:y=120:w=1120:h=520:color=0x2c2d3d:t=fill:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'`,
    );
  filtros.push(
    `drawtext=fontfile=fonte.ttf:textfile=${nome}:fontcolor=0xffffff:fontsize=38:line_spacing=12:x=96:y=150:expansion=none:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'`,
  );
}
const ultimo = narracao.intervalos.at(-1);
if (ultimo === undefined) throw new Error("Gravação sem segmentos");
verificarPrazo();
const codigoErroFFmpeg = (erro: Error) => {
  if (!("code" in erro)) return "SEM_CODIGO";
  switch (erro.code) {
    case "ABORT_ERR":
    case "ENOENT":
    case "EACCES":
    case "EPERM":
    case "EAGAIN":
    case "ENOMEM":
      return erro.code;
    default:
      return "CODIGO_NAO_RECONHECIDO";
  }
};
const diagnosticoErroFFmpeg = (erro: Error) => {
  const codigo = codigoErroFFmpeg(erro);
  if (erro.cause instanceof Error)
    return `codigo=${codigo} codigo_causa=${codigoErroFFmpeg(erro.cause)}`;
  return `codigo=${codigo}`;
};
let prazoFFmpegExpirado = false;
let ffmpegFalhou = false;
await new Promise<void>((concluir, falhar) => {
  const processo = spawn(
    "ffmpeg",
    [
      "-nostdin",
      "-n",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      `color=c=0x13131a:s=1280x720:r=25:d=${ultimo.fimQuadro / 25}`,
      "-f",
      "s16le",
      "-ar",
      "24000",
      "-ac",
      "1",
      "-i",
      pcm,
      "-vf",
      filtros.join(","),
      "-c:v",
      "libx264",
      "-tune",
      "stillimage",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      join(lote, nomeVideo),
    ],
    { cwd: trabalho, signal: sinal, stdio: ["ignore", "ignore", "ignore"] },
  );
  let erro: Error | undefined;
  const aoExpirar = () => {
    prazoFFmpegExpirado = true;
    falhar(
      new Error("Prazo da gravação excedido durante FFmpeg", {
        cause: erro === undefined ? prazoSinal.reason : erro,
      }),
    );
  };
  processo.once("error", (causa) => {
    erro = causa;
    if (prazoFFmpegExpirado)
      console.error(
        `etapa=ffmpeg evento=erro_tardio ${diagnosticoErroFFmpeg(causa)}`,
      );
  });
  processo.once("close", (codigo, motivo) => {
    prazoSinal.removeEventListener("abort", aoExpirar);
    if (prazoFFmpegExpirado) {
      console.error(
        `etapa=ffmpeg evento=close_tardio codigo_saida=${codigo} sinal=${motivo}`,
      );
      return;
    }
    if (codigo !== 0)
      console.error(
        `etapa=ffmpeg evento=close codigo_saida=${codigo} sinal=${motivo}`,
      );
    if (erro !== undefined) falhar(erro);
    else if (codigo === 0) concluir();
    else {
      falhar(new Error(`ffmpeg terminou: código ${codigo}, sinal ${motivo}`));
    }
  });
  prazoSinal.addEventListener("abort", aoExpirar, { once: true });
  if (prazoSinal.aborted) aoExpirar();
}).catch((causa) => {
  ffmpegFalhou = true;
  if (causa instanceof Error) {
    console.error(
      `etapa=ffmpeg evento=${prazoFFmpegExpirado ? "prazo" : "falha"} ${diagnosticoErroFFmpeg(causa)}`,
    );
  } else {
    console.error("etapa=ffmpeg evento=falha codigo=CAUSA_NAO_RECONHECIDA");
  }
  process.exitCode = 1;
});
if (!ffmpegFalhou) {
  verificarPrazo();
  await writeFile(join(lote, nomeLegenda), narracao.vtt, { signal: sinal });
  verificarPrazo();
  if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
  verificarPrazo();
  publicando = true;
  await rename(lote, destino);
  console.log(`Gravação publicada: ${destino}`);
}
