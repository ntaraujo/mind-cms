import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { coletaAvaliacaoSchema, type ColetaAvaliacao } from "@mind/contrato";
import type { Caso } from "./casos";

type Registro = ColetaAvaliacao["registros"][number];
export class FalhaRodada extends Error {
  constructor(
    readonly motivo:
      | "Diretório privado dentro do Git."
      | "Caminho da rodada não é um diretório local."
      | "Artefato da rodada não é um arquivo regular."
      | "Usuário do Windows sem SID."
      | "Manifesto diferente do emitido pela coleta."
      | "Rodada ou matriz divergente."
      | "Caso ausente ou divergente."
      | "Arquivo de caso alterado."
      | "Conjunto de pareceres divergente."
      | "Conjunto de evidências divergente.",
  ) {
    super(motivo);
  }
}

const resumo = (conteudo: string | Uint8Array) =>
  createHash("sha256").update(conteudo).digest("hex");
export const resumoMatriz = (casos: readonly Caso[]) =>
  resumo(JSON.stringify(casos));
export const pastaRodada = (rodada: string) =>
  join(homedir(), `.mind-avaliacao-${rodada}`);

export const iniciarRodada = async (pasta: string) => {
  let pai = await realpath(dirname(pasta));
  for (;;) {
    if (lstatSync(join(pai, ".git"), { throwIfNoEntry: false }) !== undefined)
      throw new FalhaRodada("Diretório privado dentro do Git.");
    if (dirname(pai) === pai) break;
    pai = dirname(pai);
  }
  await mkdir(pasta, { mode: 0o700 });
  if (process.platform === "win32") {
    const usuario = execFileSync("whoami.exe", ["/user", "/fo", "csv", "/nh"], {
      encoding: "utf8",
      timeout: 10000,
    });
    const sid = usuario.match(/S-1-\d+(?:-\d+)+/u);
    if (!sid) throw new FalhaRodada("Usuário do Windows sem SID.");
    execFileSync(
      "icacls.exe",
      [pasta, "/inheritance:r", "/grant:r", `*${sid[0]}:(OI)(CI)F`],
      { timeout: 10000, stdio: "pipe" },
    );
  }
  for (const sub of ["evidencias", "privacidade", "pareceres"])
    await mkdir(join(pasta, sub), { mode: 0o700 });
};

const salvar = async (caminho: string, texto: string) => {
  const temporario = `${caminho}.pendente`;
  await writeFile(temporario, texto, {
    flag: "wx",
    mode: 0o600,
    signal: AbortSignal.timeout(15000),
  });
  await rename(temporario, caminho);
  return resumo(texto);
};

const caminhoCaso = (pasta: string, caso: Registro["caso"]) =>
  join(
    pasta,
    caso.resultado === "observado" ? "evidencias" : "privacidade",
    `${caso.id}.json`,
  );

export const salvarCaso = async (
  pasta: string,
  caso: Registro["caso"],
  texto: string,
) => ({
  caso,
  resumo: await salvar(caminhoCaso(pasta, caso), texto),
});

export const concluirColeta = (pasta: string, coleta: ColetaAvaliacao) =>
  salvar(join(pasta, "coleta.json"), JSON.stringify(coleta, null, 2));

const ler = (arquivo: string) => {
  if (!lstatSync(arquivo).isFile())
    throw new FalhaRodada("Artefato da rodada não é um arquivo regular.");
  return readFile(arquivo, { signal: AbortSignal.timeout(15000) });
};

const decodificar = (bytes: Uint8Array) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

export const abrirColeta = async (
  pasta: string,
  rodada: string,
  recibo: string,
  casos: readonly Caso[],
) => {
  for (const sub of [".", "evidencias", "privacidade", "pareceres"]) {
    if (!lstatSync(join(pasta, sub)).isDirectory())
      throw new FalhaRodada("Caminho da rodada não é um diretório local.");
  }
  const manifesto = await ler(join(pasta, "coleta.json"));
  if (resumo(manifesto) !== recibo)
    throw new FalhaRodada("Manifesto diferente do emitido pela coleta.");
  const coleta = coletaAvaliacaoSchema.parse(
    JSON.parse(decodificar(manifesto)),
  );
  if (
    coleta.avaliacao !== rodada ||
    coleta.matriz !== resumoMatriz(casos) ||
    coleta.registros.length !== casos.length
  )
    throw new FalhaRodada("Rodada ou matriz divergente.");
  const esperados = new Set<string>();
  const pares = coleta.registros.map((registro, i) => {
    const { caso } = registro;
    const original = casos[i];
    if (
      !original ||
      original.id !== caso.id ||
      original.categoria !== caso.categoria
    )
      throw new FalhaRodada("Caso ausente ou divergente.");
    if (caso.resultado === "observado") {
      if (caso.rodada !== rodada)
        throw new FalhaRodada("Rodada ou matriz divergente.");
      esperados.add(`${caso.id}.json`);
    }
    return { caso: original, observado: caso, resumo: registro.resumo };
  });
  for (const sub of ["evidencias", "pareceres"]) {
    const arquivos = await readdir(join(pasta, sub), { withFileTypes: true });
    if (
      arquivos.length !== esperados.size ||
      arquivos.some((f) => !f.isFile() || !esperados.has(f.name))
    )
      throw new FalhaRodada(
        sub === "pareceres"
          ? "Conjunto de pareceres divergente."
          : "Conjunto de evidências divergente.",
      );
  }
  for (const par of pares) {
    if (resumo(await ler(caminhoCaso(pasta, par.observado))) !== par.resumo)
      throw new FalhaRodada("Arquivo de caso alterado.");
  }
  return {
    data: coleta.data,
    versoesDeclaradas: coleta.versoesDeclaradas,
    pares,
  };
};

export const arquivoParecer = async (pasta: string, id: string) =>
  decodificar(await ler(join(pasta, "pareceres", `${id}.json`)));
