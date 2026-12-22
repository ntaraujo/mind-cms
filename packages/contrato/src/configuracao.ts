import { Data, type Effect } from "effect";
import { z } from "zod";

import type { ContextoAutenticado } from "./contexto";

import {
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { aulasPorSemanaSchema } from "./progresso";
import { rotaAutenticada, rotaServico, rotaSessaoOuChaveApi } from "./rota";

const identificadorConfiguravel = z.string().min(1);

export const limiteConclusaoVideoSchema = z.number().min(0).max(1);

const valorDaChave = <const Chave extends string, Valor extends z.ZodType>(
  chave: Chave,
  valor: Valor,
) => z.strictObject({ chave: z.literal(chave), valor });

const objetoCursoSchema = z.strictObject({
  tipo: z.literal("curso"),
  cursoId: cursoIdSchema,
});
const objetoPrioridadeSchema = z.discriminatedUnion("tipo", [
  objetoCursoSchema,
  z.strictObject({ tipo: z.literal("jornada"), jornadaId: jornadaIdSchema }),
]);
export type ObjetoPrioridade = z.infer<typeof objetoPrioridadeSchema>;

const valorEscalarSchema = z.discriminatedUnion("chave", [
  valorDaChave(
    "questionarioPerfilInicial",
    identificadorConfiguravel.nullable(),
  ),
  valorDaChave("regraRecomendacao", identificadorConfiguravel.nullable()),
  valorDaChave("bemEstarLigado", z.boolean()),
  valorDaChave("metaSemanalPadrao", aulasPorSemanaSchema),
  valorDaChave("limiteConclusaoVideo", limiteConclusaoVideoSchema),
]);
const valorPrioridadeSchema = valorDaChave(
  "prioridadeTrilha",
  z.strictObject({ objeto: objetoPrioridadeSchema, prioridade: z.number() }),
);
const valorObrigatoriaSchema = valorDaChave(
  "trilhaObrigatoria",
  z.strictObject({ objeto: objetoCursoSchema, prazoEm: z.iso.date() }),
);
export const valorConfiguracaoSchema = z.discriminatedUnion("chave", [
  valorPrioridadeSchema,
  valorObrigatoriaSchema,
  valorEscalarSchema,
]);
export type ValorConfiguracao = z.infer<typeof valorConfiguracaoSchema>;
export type ChaveConfiguracao = ValorConfiguracao["chave"];

const chaveConfiguracaoSchema = z.union([
  valorPrioridadeSchema.shape.chave,
  valorObrigatoriaSchema.shape.chave,
  ...valorEscalarSchema.options.map((esquema) => esquema.shape.chave),
]);

export const alvoGlobalConfiguracaoSchema = z.strictObject({
  camada: z.literal("global"),
});

export const alvoDaEmpresaConfiguracaoSchema = z.discriminatedUnion("camada", [
  z.strictObject({ camada: z.literal("empresa"), empresaId: empresaIdSchema }),
  z.strictObject({
    camada: z.literal("turma"),
    empresaId: empresaIdSchema,
    turmaId: identificadorConfiguravel,
  }),
  z.strictObject({
    camada: z.literal("trilha"),
    empresaId: empresaIdSchema,
    trilhaId: identificadorConfiguravel,
  }),
  z.strictObject({
    camada: z.literal("aluno"),
    empresaId: empresaIdSchema,
    alunoId: usuarioIdSchema,
  }),
]);
export const alvoConfiguracaoSchema = z.discriminatedUnion("camada", [
  alvoGlobalConfiguracaoSchema,
  alvoDaEmpresaConfiguracaoSchema,
]);
export type AlvoConfiguracao = z.infer<typeof alvoConfiguracaoSchema>;

const contextoConfiguracaoSchema = z.strictObject({
  empresaId: empresaIdSchema,
  recorte: z
    .discriminatedUnion("camada", [
      z.strictObject({
        camada: z.literal("turma"),
        id: identificadorConfiguravel,
      }),
      z.strictObject({
        camada: z.literal("trilha"),
        id: identificadorConfiguravel,
      }),
    ])
    .nullable(),
  alunoId: usuarioIdSchema.nullable(),
});
export type ContextoConfiguracao = z.infer<typeof contextoConfiguracaoSchema>;

export const sobrescritaIdSchema = z.string().min(1).brand<"SobrescritaId">();
const identificadorSobrescritaSchema = z.strictObject({
  id: sobrescritaIdSchema,
  alvo: alvoConfiguracaoSchema,
});
export type IdentificadorSobrescrita = z.infer<
  typeof identificadorSobrescritaSchema
>;
const removerSobrescritaSchema = z.union([
  identificadorSobrescritaSchema,
  z.strictObject({ id: sobrescritaIdSchema }),
]);
export type RemoverSobrescrita = z.infer<typeof removerSobrescritaSchema>;

const origemSobrescritaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("codigo") }),
  z.strictObject({ tipo: z.literal("usuario"), usuarioId: usuarioIdSchema }),
  z.strictObject({
    tipo: z.literal("chaveApi"),
    chaveApiId: identificadorConfiguravel,
  }),
]);
export type OrigemSobrescrita = z.infer<typeof origemSobrescritaSchema>;

const gravarSobrescritaSchema = z.strictObject({
  dado: valorConfiguracaoSchema,
  alvo: alvoConfiguracaoSchema,
  expiraEm: z.iso.datetime().nullable(),
  textoVisivel: z.string().trim().min(1).nullable(),
});
export type GravarSobrescrita = z.infer<typeof gravarSobrescritaSchema>;

const registroSobrescritaSchema = gravarSobrescritaSchema.extend({
  origem: origemSobrescritaSchema,
});
export type RegistroSobrescrita = z.infer<typeof registroSobrescritaSchema>;
const sobrescritaConfiguracaoSchema = registroSobrescritaSchema.extend({
  id: sobrescritaIdSchema,
});
export type SobrescritaConfiguracao = z.infer<
  typeof sobrescritaConfiguracaoSchema
>;

export type Sobrescrita = SobrescritaConfiguracao;

const passoConfiguracaoSchema = z.union([
  sobrescritaConfiguracaoSchema,
  z.strictObject({
    dado: valorEscalarSchema,
    alvo: z.strictObject({ camada: z.literal("padrao") }),
    origem: z.strictObject({ tipo: z.literal("codigo") }),
    expiraEm: z.null(),
    textoVisivel: z.null(),
  }),
]);
export type PassoConfiguracao = z.infer<typeof passoConfiguracaoSchema>;

const lerConfiguracaoSchema = z.strictObject({
  chave: chaveConfiguracaoSchema,
  contexto: contextoConfiguracaoSchema,
});
export type LerConfiguracao = z.infer<typeof lerConfiguracaoSchema>;
const entradaCadeiaSchema = z.union([
  lerConfiguracaoSchema,
  z.strictObject({
    chave: chaveConfiguracaoSchema,
    usuarioId: usuarioIdSchema,
  }),
]);
export const filtroSobrescritasSchema = z.strictObject({
  chave: chaveConfiguracaoSchema.nullable(),
  alvo: alvoConfiguracaoSchema.nullable(),
});
export type FiltroSobrescritas = z.infer<typeof filtroSobrescritasSchema>;

const configuracaoResolvidaSchema = z.strictObject({
  vencedora: passoConfiguracaoSchema,
  cadeia: z.array(passoConfiguracaoSchema).readonly(),
});
export type ConfiguracaoResolvida = z.infer<typeof configuracaoResolvidaSchema>;

export const configuracaoEscoposApi = {
  ler: "configuracao:ler",
  alterar: "configuracao:alterar",
} as const;

const textoConfiguracaoVisivel = gravarSobrescritaSchema.shape.textoVisivel;
const minhaConfiguracaoSchema = z.strictObject({
  metaSemanalPadrao: aulasPorSemanaSchema,
  limiteConclusaoVideo: limiteConclusaoVideoSchema,
  obrigatorios: z
    .array(
      valorObrigatoriaSchema.shape.valor.extend({
        textoVisivel: textoConfiguracaoVisivel,
      }),
    )
    .readonly(),
  prioridades: z
    .array(
      valorPrioridadeSchema.shape.valor.extend({
        textoVisivel: textoConfiguracaoVisivel,
      }),
    )
    .readonly(),
});
export type MinhaConfiguracao = z.infer<typeof minhaConfiguracaoSchema>;

const origemAtribuicaoSchema = z.strictObject({
  camada: z.union([
    alvoGlobalConfiguracaoSchema.shape.camada,
    ...alvoDaEmpresaConfiguracaoSchema.options.map((alvo) => alvo.shape.camada),
  ]),
  tipo: z.union(
    origemSobrescritaSchema.options.map((origem) => origem.shape.tipo),
  ),
});

export const atribuicoesRecomendacaoSchema = z.strictObject({
  obrigatorios: z
    .array(
      valorObrigatoriaSchema.shape.valor.extend({
        origem: origemAtribuicaoSchema,
        textoVisivel: textoConfiguracaoVisivel,
      }),
    )
    .readonly(),
  prioridades: z
    .array(
      valorPrioridadeSchema.shape.valor.extend({
        origem: origemAtribuicaoSchema,
        textoVisivel: textoConfiguracaoVisivel,
      }),
    )
    .readonly(),
});
export type AtribuicoesRecomendacao = z.infer<
  typeof atribuicoesRecomendacaoSchema
>;
export const configuracaoServicoContrato = {
  atribuicoesRecomendacao: rotaServico(
    {
      recurso: "configuracao.atribuicoesRecomendacao",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.output(atribuicoesRecomendacaoSchema),
  ),
};
export type LerAtribuicoesRecomendacao = (
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) => Effect.Effect<AtribuicoesRecomendacao, FalhaLeituraConfiguracao>;

/** A leitura interna de Configuração falhou; `causa` é a falha original. */
export class FalhaLeituraConfiguracao extends Data.TaggedError(
  "FalhaLeituraConfiguracao",
)<{ readonly causa: unknown }> {}

export const chavesMinhaConfiguracao: readonly ChaveConfiguracao[] = [
  "metaSemanalPadrao",
  "limiteConclusaoVideo",
  "trilhaObrigatoria",
  "prioridadeTrilha",
];

export const contextoMinhaConfiguracao = ({
  empresaId,
  usuarioId,
}: Pick<
  ContextoAutenticado,
  "empresaId" | "usuarioId"
>): ContextoConfiguracao => ({ empresaId, recorte: null, alunoId: usuarioId });

export const configuracaoContrato = {
  minhaConfiguracao: rotaAutenticada(
    {
      recurso: "configuracao.minhaConfiguracao",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.input(z.strictObject({})).output(minhaConfiguracaoSchema),
  ),
  cadeia: rotaSessaoOuChaveApi(
    {
      recurso: "configuracao.cadeia",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(entradaCadeiaSchema)
        .output(z.array(configuracaoResolvidaSchema).readonly()),
  ),
  sobrescritas: rotaSessaoOuChaveApi(
    {
      recurso: "configuracao.sobrescritas",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(filtroSobrescritasSchema)
        .output(z.array(sobrescritaConfiguracaoSchema).readonly()),
  ),
  gravarSobrescrita: rotaSessaoOuChaveApi(
    {
      recurso: "configuracao.gravarSobrescrita",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(gravarSobrescritaSchema).output(sobrescritaConfiguracaoSchema),
  ),
  removerSobrescrita: rotaSessaoOuChaveApi(
    {
      recurso: "configuracao.removerSobrescrita",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(removerSobrescritaSchema)
        .output(z.strictObject({ removida: z.boolean() })),
  ),
};

export const configuracaoAlteradaPayloadSchema =
  identificadorSobrescritaSchema.extend({
    chave: chaveConfiguracaoSchema,
    acao: z.enum(["gravada", "removida"]),
  });

type ValorEscalar = z.infer<typeof valorEscalarSchema>;
type ChaveEscalar = ValorEscalar["chave"];
export const padroesConfiguracao: {
  [C in ChaveEscalar]: Extract<ValorEscalar, { chave: C }>;
} = {
  questionarioPerfilInicial: {
    chave: "questionarioPerfilInicial",
    valor: null,
  },
  regraRecomendacao: { chave: "regraRecomendacao", valor: null },
  bemEstarLigado: { chave: "bemEstarLigado", valor: false },
  metaSemanalPadrao: { chave: "metaSemanalPadrao", valor: 2 },
  limiteConclusaoVideo: { chave: "limiteConclusaoVideo", valor: 0.8 },
};

export const objetoDaSobrescrita = (dado: ValorConfiguracao): string | null => {
  if (dado.chave !== "prioridadeTrilha" && dado.chave !== "trilhaObrigatoria")
    return null;
  const { objeto } = dado.valor;
  return objeto.tipo === "curso"
    ? `curso:${objeto.cursoId}`
    : `jornada:${objeto.jornadaId}`;
};

export const escopoDoAlvo = (alvo: AlvoConfiguracao) => {
  switch (alvo.camada) {
    case "global":
      return { empresaId: null, alvoId: null };
    case "empresa":
      return { empresaId: alvo.empresaId, alvoId: null };
    case "turma":
      return { empresaId: alvo.empresaId, alvoId: alvo.turmaId };
    case "trilha":
      return { empresaId: alvo.empresaId, alvoId: alvo.trilhaId };
    case "aluno":
      return { empresaId: alvo.empresaId, alvoId: alvo.alunoId };
  }
};

export const alvosDaConfiguracao = ({
  empresaId,
  recorte,
  alunoId,
}: ContextoConfiguracao) => {
  const alvos: AlvoConfiguracao[] = [
    { camada: "global" },
    { camada: "empresa", empresaId },
  ];
  if (recorte?.camada === "turma")
    alvos.push({ camada: "turma", empresaId, turmaId: recorte.id });
  if (recorte?.camada === "trilha")
    alvos.push({ camada: "trilha", empresaId, trilhaId: recorte.id });
  if (alunoId !== null) alvos.push({ camada: "aluno", empresaId, alunoId });
  return alvos;
};
export const chaveDoAlvoConfiguracao = (alvo: AlvoConfiguracao) => {
  const { empresaId, alvoId } = escopoDoAlvo(alvo);
  return JSON.stringify([alvo.camada, empresaId, alvoId]);
};

const ordemDaCamada = {
  global: 1,
  empresa: 2,
  turma: 3,
  trilha: 3,
  aluno: 4,
} satisfies Record<AlvoConfiguracao["camada"], number>;
const ordenarSobrescritasVigentes = (
  registros: readonly SobrescritaConfiguracao[],
  agora: number,
) =>
  registros
    .filter(
      (registro) =>
        registro.expiraEm === null || Date.parse(registro.expiraEm) > agora,
    )
    .sort(
      (a, b) => ordemDaCamada[a.alvo.camada] - ordemDaCamada[b.alvo.camada],
    );

type DadoEscalarDaChave<Chave extends ChaveEscalar> = Extract<
  ValorEscalar,
  { chave: Chave }
>;

const ehDadoEscalarDaChave = <Chave extends ChaveEscalar>(
  dado: ValorConfiguracao,
  chave: Chave,
): dado is DadoEscalarDaChave<Chave> => dado.chave === chave;

export const resolverEscalar = <Chave extends ChaveEscalar>(
  chave: Chave,
  registros: readonly SobrescritaConfiguracao[],
  agora: number,
): DadoEscalarDaChave<Chave> =>
  ordenarSobrescritasVigentes(registros, agora).reduce<
    DadoEscalarDaChave<Chave>
  >(
    (vencedora, { dado }) =>
      ehDadoEscalarDaChave(dado, chave) ? dado : vencedora,
    padroesConfiguracao[chave],
  );

export const resolverCadeiasConfiguracao = (
  chave: ChaveConfiguracao,
  registros: readonly SobrescritaConfiguracao[],
  agora: number,
): readonly ConfiguracaoResolvida[] => {
  const grupos = new Map<string | null, ConfiguracaoResolvida>();
  if (chave !== "prioridadeTrilha" && chave !== "trilhaObrigatoria") {
    const padrao: PassoConfiguracao = {
      dado: padroesConfiguracao[chave],
      alvo: { camada: "padrao" },
      origem: { tipo: "codigo" },
      expiraEm: null,
      textoVisivel: null,
    };
    grupos.set(null, { vencedora: padrao, cadeia: [padrao] });
  }
  for (const registro of ordenarSobrescritasVigentes(registros, agora)) {
    const objeto = objetoDaSobrescrita(registro.dado);
    const grupo = grupos.get(objeto);
    grupos.set(objeto, {
      vencedora: registro,
      cadeia: grupo === undefined ? [registro] : [...grupo.cadeia, registro],
    });
  }
  return [...grupos.entries()]
    .sort(([a], [b]) =>
      a === b ? 0 : a === null || (b !== null && a < b) ? -1 : 1,
    )
    .map(([, cadeia]) => cadeia);
};

export const resolverMinhaConfiguracao = (
  registros: readonly SobrescritaConfiguracao[],
  agora: number,
): MinhaConfiguracao => {
  const vencedoras = (chave: ChaveConfiguracao) =>
    resolverCadeiasConfiguracao(
      chave,
      registros.filter((registro) => registro.dado.chave === chave),
      agora,
    ).map(({ vencedora }) => vencedora);
  return {
    metaSemanalPadrao: resolverEscalar("metaSemanalPadrao", registros, agora)
      .valor,
    limiteConclusaoVideo: resolverEscalar(
      "limiteConclusaoVideo",
      registros,
      agora,
    ).valor,
    obrigatorios: vencedoras("trilhaObrigatoria").flatMap(
      ({ dado, textoVisivel }) =>
        dado.chave === "trilhaObrigatoria"
          ? [{ ...dado.valor, textoVisivel }]
          : [],
    ),
    prioridades: vencedoras("prioridadeTrilha").flatMap(
      ({ dado, textoVisivel }) =>
        dado.chave === "prioridadeTrilha"
          ? [{ ...dado.valor, textoVisivel }]
          : [],
    ),
  };
};

export const resolverAtribuicoesRecomendacao = (
  registros: readonly SobrescritaConfiguracao[],
  agora: number,
): AtribuicoesRecomendacao => {
  const vencedoras = (chave: "trilhaObrigatoria" | "prioridadeTrilha") =>
    resolverCadeiasConfiguracao(
      chave,
      registros.filter((registro) => registro.dado.chave === chave),
      agora,
    ).map(({ vencedora }) => vencedora);
  return projetarAtribuicoesRecomendacao(
    vencedoras("trilhaObrigatoria"),
    vencedoras("prioridadeTrilha"),
  );
};

export const projetarAtribuicoesRecomendacao = (
  obrigatorios: readonly PassoConfiguracao[],
  prioridades: readonly PassoConfiguracao[],
): AtribuicoesRecomendacao => {
  return {
    obrigatorios: obrigatorios.flatMap((vencedora) =>
      vencedora.dado.chave === "trilhaObrigatoria" &&
      vencedora.alvo.camada !== "padrao"
        ? [
            {
              ...vencedora.dado.valor,
              origem: {
                camada: vencedora.alvo.camada,
                tipo: vencedora.origem.tipo,
              },
              textoVisivel: vencedora.textoVisivel,
            },
          ]
        : [],
    ),
    prioridades: prioridades.flatMap((vencedora) =>
      vencedora.dado.chave === "prioridadeTrilha" &&
      vencedora.alvo.camada !== "padrao"
        ? [
            {
              ...vencedora.dado.valor,
              origem: {
                camada: vencedora.alvo.camada,
                tipo: vencedora.origem.tipo,
              },
              textoVisivel: vencedora.textoVisivel,
            },
          ]
        : [],
    ),
  };
};

/** As camadas da configuração, da mais geral para a mais específica. */
export const camadaConfiguracaoSchema = z.enum([
  "padrao",
  "global",
  "empresa",
  "turma",
  "trilha",
  "aluno",
]);
export type CamadaConfiguracao = z.infer<typeof camadaConfiguracaoSchema>;

/**
 * De onde veio uma decisão que o aluno vê. A origem é sempre registrada;
 * `textoVisivel` é o que o aluno lê sobre ela, ou `null` quando a
 * sobrescrita decide não mostrar.
 */
export const origemSchema = z.strictObject({
  camada: camadaConfiguracaoSchema,
  definidaPor: z.string().min(1),
  textoVisivel: z.string().min(1).nullable(),
});
export type Origem = z.infer<typeof origemSchema>;

export type ValorBemEstarLigado = Extract<
  ValorConfiguracao,
  { chave: "bemEstarLigado" }
>;

/** Leitura interna para os módulos; não expõe a gestão de Configuração ao aluno. */
export type LerBemEstarLigado = (
  contexto: Pick<ContextoAutenticado, "empresaId">,
) => Effect.Effect<ValorBemEstarLigado, FalhaLeituraConfiguracao>;
