import { readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import {
  duracoesVideosDemonstracaoSchema,
  midiasDemonstracaoSchema,
  projetarMidiasPublicasDemonstracao,
} from "@mind/contrato";
import { listarVideosDoAcervo } from "@mind/mock";
import { Effect, Redacted } from "effect";
import { carregarAcervoDemonstracao } from "./acervo";

class FalhaProjecao extends Error {
  constructor(
    readonly falha: Extract<
      ReturnType<typeof projetarMidiasPublicasDemonstracao>,
      { estado: "falha" }
    >,
  ) {
    super("Falha na projeção de metadados públicos", {
      cause: Redacted.make(falha),
    });
  }
}

let etapa = "argumentos";

try {
  const [caminhoDuracoes, destino, ...resto] = Bun.argv.slice(2);
  if (
    caminhoDuracoes === undefined ||
    destino === undefined ||
    resto.length !== 0 ||
    !isAbsolute(caminhoDuracoes) ||
    !isAbsolute(destino)
  ) {
    throw new Error(
      "Informe os caminhos absolutos do JSON de durações e do destino novo",
    );
  }

  etapa = "manifesto_entrada";
  const manifesto = process.env["MIND_DEMO_MIDIAS"];
  if (manifesto === undefined || manifesto.trim() === "")
    throw new Error("Defina MIND_DEMO_MIDIAS");
  etapa = "manifesto_json";
  const manifestoBruto = JSON.parse(manifesto);
  etapa = "manifesto_validacao";
  const resultadoManifesto = midiasDemonstracaoSchema.safeParse(manifestoBruto);
  if (!resultadoManifesto.success) {
    if (
      resultadoManifesto.error.issues.some(
        (issue) =>
          issue.code === "custom" &&
          issue.path.length === 2 &&
          issue.path[0] === "gravacao" &&
          (issue.path[1] === "arquivoId" || issue.path[1] === "legendaId"),
      )
    )
      etapa = "manifesto_referencia_ausente";
    throw resultadoManifesto.error;
  }
  const midias = resultadoManifesto.data;

  etapa = "duracoes_leitura";
  const textoDuracoes = await readFile(caminhoDuracoes, "utf8");
  etapa = "duracoes_json";
  const duracoesBrutas = JSON.parse(textoDuracoes);
  etapa = "duracoes_validacao";
  const duracoes = duracoesVideosDemonstracaoSchema.parse(duracoesBrutas);

  etapa = "inventario_leitura";
  const acervo = await carregarAcervoDemonstracao();
  etapa = "inventario_validacao";
  const videos = listarVideosDoAcervo(acervo);

  etapa = "projecao";
  const resultado = await Effect.runPromise(
    Effect.gen(function* () {
      const projecao = projetarMidiasPublicasDemonstracao(
        midias,
        duracoes,
        videos,
      );
      if (projecao.estado === "falha") return yield* Effect.fail(projecao);
      return projecao.valor;
    }).pipe(
      Effect.match({
        onFailure: (falha) => new FalhaProjecao(falha),
        onSuccess: (publico) => publico,
      }),
    ),
  );
  if (resultado instanceof FalhaProjecao) throw resultado;
  const publico = resultado;
  const textoPublico = `${JSON.stringify(publico, null, 2)}\n`;

  etapa = "destino";
  const repositorio = await realpath(new URL("../../../", import.meta.url));
  const pastaDestino = await realpath(dirname(destino));
  const distancia = relative(repositorio, pastaDestino);
  if (
    distancia === "" ||
    (distancia !== ".." &&
      !distancia.startsWith(`..${sep}`) &&
      !isAbsolute(distancia))
  ) {
    throw new Error("O destino deve estar fora do repositório");
  }

  etapa = "gravacao";
  await writeFile(join(pastaDestino, basename(destino)), textoPublico, {
    encoding: "utf8",
    flag: "wx",
  });
  console.log("Metadados públicos preparados no destino informado.");
} catch (causa) {
  let motivo = "falha_nao_classificada";
  if (etapa === "argumentos") motivo = "argumentos_invalidos";
  else if (etapa === "manifesto_entrada") motivo = "manifesto_ausente";
  else if (
    (etapa === "manifesto_json" || etapa === "duracoes_json") &&
    causa instanceof SyntaxError
  )
    motivo = "json_invalido";
  else if (etapa === "manifesto_validacao" || etapa === "duracoes_validacao")
    motivo = "validacao_invalida";
  else if (etapa === "manifesto_referencia_ausente")
    motivo = "referencia_ausente";
  else if (etapa === "inventario_validacao") motivo = "inventario_invalido";
  else if (etapa === "projecao" && causa instanceof FalhaProjecao)
    motivo = causa.falha.motivo;
  else if (
    causa instanceof Error &&
    "code" in causa &&
    (etapa === "duracoes_leitura" ||
      etapa === "inventario_leitura" ||
      etapa === "destino" ||
      etapa === "gravacao")
  ) {
    if (causa.code === "ENOENT") motivo = "caminho_ausente";
    else if (causa.code === "EEXIST" && etapa === "gravacao")
      motivo = "destino_existente";
    else if (causa.code === "EACCES" || causa.code === "EPERM")
      motivo = "acesso_negado";
    else motivo = "falha_sistema_arquivos";
  } else if (etapa === "destino" && causa instanceof Error)
    motivo = "destino_invalido";
  throw new Error(
    `Falha na preparação de metadados públicos: ${etapa}; ${motivo}`,
    {
      cause: Redacted.make(causa),
    },
  );
}
