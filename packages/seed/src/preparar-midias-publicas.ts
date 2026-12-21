import { readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import {
  duracoesVideosDemonstracaoSchema,
  midiasDemonstracaoSchema,
  projetarMidiasPublicasDemonstracao,
} from "@mind/contrato";
import { BunRuntime } from "@effect/platform-bun";
import { listarVideosDoAcervo } from "@mind/mock";
import { Data, Effect, Redacted } from "effect";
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

type Etapa =
  | "argumentos"
  | "manifesto_entrada"
  | "manifesto_json"
  | "manifesto_validacao"
  | "manifesto_referencia_ausente"
  | "duracoes_leitura"
  | "duracoes_json"
  | "duracoes_validacao"
  | "inventario_leitura"
  | "inventario_validacao"
  | "projecao"
  | "destino"
  | "gravacao";

/** Falha de uma etapa da preparação, com a causa original. */
class FalhaEtapa extends Data.TaggedError("FalhaEtapa")<{
  readonly etapa: Etapa;
  readonly causa: unknown;
}> {}

/** Falha final do script: etapa e motivo legíveis, causa protegida. */
class FalhaPreparacaoMidias extends Error {
  constructor(
    readonly etapa: Etapa,
    readonly motivo: string,
    causa: unknown,
  ) {
    super(`Falha na preparação de metadados públicos: ${etapa}; ${motivo}`, {
      cause: Redacted.make(causa),
    });
  }
}

const naEtapa = <A>(etapa: Etapa, executar: () => A) =>
  Effect.try({
    try: executar,
    catch: (causa) => new FalhaEtapa({ etapa, causa }),
  });

const naCausa = (etapa: Etapa) => (causa: unknown) =>
  new FalhaEtapa({ etapa, causa });

const falharNaEtapa = (etapa: Etapa, causa: unknown) =>
  Effect.fail(new FalhaEtapa({ etapa, causa }));

const classificar = ({ etapa, causa }: FalhaEtapa): string => {
  if (etapa === "argumentos") return "argumentos_invalidos";
  if (etapa === "manifesto_entrada") return "manifesto_ausente";
  if (
    (etapa === "manifesto_json" || etapa === "duracoes_json") &&
    causa instanceof SyntaxError
  )
    return "json_invalido";
  if (etapa === "manifesto_validacao" || etapa === "duracoes_validacao")
    return "validacao_invalida";
  if (etapa === "manifesto_referencia_ausente") return "referencia_ausente";
  if (etapa === "inventario_validacao") return "inventario_invalido";
  if (etapa === "projecao" && causa instanceof FalhaProjecao)
    return causa.falha.motivo;
  if (
    causa instanceof Error &&
    "code" in causa &&
    (etapa === "duracoes_leitura" ||
      etapa === "inventario_leitura" ||
      etapa === "destino" ||
      etapa === "gravacao")
  ) {
    if (causa.code === "ENOENT") return "caminho_ausente";
    if (causa.code === "EEXIST" && etapa === "gravacao")
      return "destino_existente";
    if (causa.code === "EACCES" || causa.code === "EPERM")
      return "acesso_negado";
    return "falha_sistema_arquivos";
  }
  if (etapa === "destino" && causa instanceof Error) return "destino_invalido";
  return "falha_nao_classificada";
};

const preparar = Effect.gen(function* () {
  const [caminhoDuracoes, destino, ...resto] = Bun.argv.slice(2);
  if (
    caminhoDuracoes === undefined ||
    destino === undefined ||
    resto.length !== 0 ||
    !isAbsolute(caminhoDuracoes) ||
    !isAbsolute(destino)
  ) {
    return yield* falharNaEtapa(
      "argumentos",
      new Error(
        "Informe os caminhos absolutos do JSON de durações e do destino novo",
      ),
    );
  }

  const manifesto = process.env["MIND_DEMO_MIDIAS"];
  if (manifesto === undefined || manifesto.trim() === "")
    return yield* falharNaEtapa(
      "manifesto_entrada",
      new Error("Defina MIND_DEMO_MIDIAS"),
    );
  const manifestoBruto = yield* naEtapa("manifesto_json", (): unknown =>
    JSON.parse(manifesto),
  );
  const resultadoManifesto = midiasDemonstracaoSchema.safeParse(manifestoBruto);
  if (!resultadoManifesto.success) {
    const referenciaAusente = resultadoManifesto.error.issues.some(
      (issue) =>
        issue.code === "custom" &&
        issue.path.length === 2 &&
        issue.path[0] === "gravacao" &&
        (issue.path[1] === "arquivoId" || issue.path[1] === "legendaId"),
    );
    return yield* falharNaEtapa(
      referenciaAusente
        ? "manifesto_referencia_ausente"
        : "manifesto_validacao",
      resultadoManifesto.error,
    );
  }
  const midias = resultadoManifesto.data;

  const textoDuracoes = yield* Effect.tryPromise({
    try: () => readFile(caminhoDuracoes, "utf8"),
    catch: naCausa("duracoes_leitura"),
  });
  const duracoesBrutas = yield* naEtapa("duracoes_json", (): unknown =>
    JSON.parse(textoDuracoes),
  );
  const duracoes = yield* naEtapa("duracoes_validacao", () =>
    duracoesVideosDemonstracaoSchema.parse(duracoesBrutas),
  );

  const acervo = yield* carregarAcervoDemonstracao().pipe(
    Effect.mapError(({ causa }) => naCausa("inventario_leitura")(causa)),
  );
  const videos = yield* listarVideosDoAcervo(acervo).pipe(
    Effect.mapError(
      (causa) => new FalhaEtapa({ etapa: "inventario_validacao", causa }),
    ),
  );

  const projecao = yield* naEtapa("projecao", () =>
    projetarMidiasPublicasDemonstracao(midias, duracoes, videos),
  );
  if (projecao.estado === "falha")
    return yield* falharNaEtapa("projecao", new FalhaProjecao(projecao));
  const publico = projecao.valor;
  const textoPublico = yield* naEtapa(
    "projecao",
    () => `${JSON.stringify(publico, null, 2)}\n`,
  );

  const repositorio = yield* Effect.tryPromise({
    try: () => realpath(new URL("../../../", import.meta.url)),
    catch: naCausa("destino"),
  });
  const pastaDestino = yield* Effect.tryPromise({
    try: () => realpath(dirname(destino)),
    catch: naCausa("destino"),
  });
  const distancia = relative(repositorio, pastaDestino);
  if (
    distancia === "" ||
    (distancia !== ".." &&
      !distancia.startsWith(`..${sep}`) &&
      !isAbsolute(distancia))
  ) {
    return yield* falharNaEtapa(
      "destino",
      new Error("O destino deve estar fora do repositório"),
    );
  }

  yield* Effect.tryPromise({
    try: () =>
      writeFile(join(pastaDestino, basename(destino)), textoPublico, {
        encoding: "utf8",
        flag: "wx",
      }),
    catch: naCausa("gravacao"),
  });
  console.log("Metadados públicos preparados no destino informado.");
});

BunRuntime.runMain(
  preparar.pipe(
    Effect.mapError(
      (falha) =>
        new FalhaPreparacaoMidias(falha.etapa, classificar(falha), falha.causa),
    ),
  ),
);
