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
import { isDeepStrictEqual } from "node:util";
import type { z } from "zod";
import {
  bloqueioAvaliacaoSchema,
  manifestoAvaliacaoSchema,
  tarefaAvaliacaoSchema,
  type ColetaAvaliacao,
} from "@mind/contrato";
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
      | "Vínculo de observação repetido."
      | "Tarefa divergente da coleta."
      | "Fatos divergentes da observação."
      | "Bloqueio divergente da coleta."
      | "Conjunto de bloqueios divergente."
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

export const fatosDaObservacao = ({
  desfecho,
  etapas,
  notificacaoFalhou,
  mascaraLocal,
  trechos,
}: z.infer<typeof tarefaAvaliacaoSchema>["evidencia"]["observacao"]) => ({
  desfecho,
  fases: etapas.map(({ fase }) => fase),
  notificacaoFalhou,
  mascaraLocal,
  fontesPorTrecho: trechos.map(({ fontes }) => fontes.map(({ tipo }) => tipo)),
});

const abrirRegistro = async (
  pasta: string,
  coleta: ColetaAvaliacao,
  caso: Caso,
  registro: Registro,
) => {
  const observado = registro.caso;
  const bytes = await ler(caminhoCaso(pasta, observado));
  if (resumo(bytes) !== registro.resumo)
    throw new FalhaRodada("Arquivo de caso alterado.");
  const texto = decodificar(bytes);
  if (observado.resultado !== "observado") {
    const bloqueio = bloqueioAvaliacaoSchema.parse(JSON.parse(texto));
    if (
      bloqueio.rodada !== coleta.avaliacao ||
      !isDeepStrictEqual(bloqueio.caso, observado)
    )
      throw new FalhaRodada("Bloqueio divergente da coleta.");
    return { caso, observado, evidencia: null };
  }
  const tarefa = tarefaAvaliacaoSchema.parse(JSON.parse(texto));
  const { evidencia } = tarefa;
  if (
    tarefa.rodada !== observado.rodada ||
    tarefa.id !== observado.id ||
    tarefa.vinculo !== observado.vinculo ||
    tarefa.modeloSolicitado !== coleta.versoesDeclaradas.modeloJuizSolicitado ||
    evidencia.categoria !== caso.categoria ||
    evidencia.criterios.length !== caso.criterios_aprovacao.length ||
    evidencia.fonteEsperada?.tipo !== caso.fonte_esperada?.tipo
  )
    throw new FalhaRodada("Tarefa divergente da coleta.");
  if (
    !isDeepStrictEqual(fatosDaObservacao(evidencia.observacao), observado.fatos)
  )
    throw new FalhaRodada("Fatos divergentes da observação.");
  return { caso, observado, evidencia };
};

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
  const coleta = manifestoAvaliacaoSchema.parse(
    JSON.parse(decodificar(manifesto)),
  );
  if (
    coleta.avaliacao !== rodada ||
    coleta.matriz !== resumoMatriz(casos) ||
    coleta.registros.length !== casos.length
  )
    throw new FalhaRodada("Rodada ou matriz divergente.");
  const esperados = new Set<string>();
  const bloqueados = new Set<string>();
  const vinculos = new Set<string>();
  const registros = coleta.registros.map((registro, i) => {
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
      if (vinculos.has(caso.vinculo))
        throw new FalhaRodada("Vínculo de observação repetido.");
      vinculos.add(caso.vinculo);
      esperados.add(`${caso.id}.json`);
    } else {
      bloqueados.add(`${caso.id}.json`);
    }
    return { original, registro };
  });
  for (const sub of ["evidencias", "pareceres", "privacidade"]) {
    const nomes = sub === "privacidade" ? bloqueados : esperados;
    const arquivos = await readdir(join(pasta, sub), { withFileTypes: true });
    if (
      arquivos.length !== nomes.size ||
      arquivos.some((f) => !f.isFile() || !nomes.has(f.name))
    )
      throw new FalhaRodada(
        sub === "pareceres"
          ? "Conjunto de pareceres divergente."
          : sub === "privacidade"
            ? "Conjunto de bloqueios divergente."
            : "Conjunto de evidências divergente.",
      );
  }
  const pares = [];
  for (const { original, registro } of registros) {
    pares.push(await abrirRegistro(pasta, coleta, original, registro));
  }
  return { manifesto: coleta, pares };
};

export const arquivoParecer = async (pasta: string, id: string) =>
  decodificar(await ler(join(pasta, "pareceres", `${id}.json`)));
