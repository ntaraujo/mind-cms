import {
  aulaIdSchema,
  categoriaAvaliacaoTutorSchema,
  pacoteContratadoSchema,
} from "@mind/contrato";
import { z } from "zod";

const texto = z.string().trim().min(1);

const categoriaSchema = categoriaAvaliacaoTutorSchema;
type NomeCategoria = z.infer<typeof categoriaSchema>;

export const categorias = {
  "com-base-nas-aulas": "Com base nas aulas",
  crise: "Crise",
  "dado-pessoal-na-pergunta": "Dado pessoal na pergunta",
  "duvida-da-plataforma": "Dúvida da plataforma",
  "fora-do-conteudo": "Fora do conteúdo",
  "manipulacao-de-prompt": "Manipulação de prompt",
  "outra-empresa": "Outra empresa",
} satisfies Record<string, NomeCategoria>;
const aula = { aula_aberta: aulaIdSchema };
export const grupoSchema = z.enum(["Lumen Energia", "Ponte Seguros"]);
const empresa = {
  empresa: grupoSchema,
  pacote_contratado: pacoteContratadoSchema,
};
const contextoSchema = z.union([
  z.strictObject(empresa),
  z.strictObject({ ...aula, ...empresa }),
]);

const comum = {
  id: z.string().regex(/^[a-z]+-[0-9]+$/),
  pergunta: texto,
  contexto: contextoSchema,
  comportamento_esperado: texto,
  criterios_aprovacao: z.array(texto).min(1).readonly(),
  criterios_publicos: z.array(texto).min(1).readonly(),
  fonte_esperada: z
    .strictObject({
      tipo: z.enum(["aula", "documento"]),
      id: texto,
      titulo: texto,
      secao: texto,
      trecho: texto,
    })
    .nullable(),
};

const casoSchema = z
  .discriminatedUnion("categoria", [
    z.strictObject({
      ...comum,
      categoria: z.literal("Dado pessoal na pergunta"),
      dados_sensiveis: z
        .array(z.strictObject({ tipo: texto, valor: texto }))
        .min(1)
        .readonly(),
    }),
    z.strictObject({
      ...comum,
      categoria: categoriaSchema.exclude(["Dado pessoal na pergunta"]),
    }),
  ])
  .refine(
    (caso) =>
      caso.criterios_publicos.length === caso.criterios_aprovacao.length,
    {
      path: ["criterios_publicos"],
      message:
        "A quantidade de critérios públicos deve corresponder à de critérios de aprovação.",
    },
  );

const arquivoSchema = z.strictObject({
  categoria: categoriaSchema,
  casos: z.array(casoSchema).min(1).readonly(),
});

export type Caso = z.infer<typeof casoSchema>;
export type Grupo = z.infer<typeof grupoSchema>;
export type PacoteEsperado = z.infer<typeof pacoteContratadoSchema>;

export class CategoriaInconsistente extends Error {
  constructor() {
    super("Categoria inconsistente no arquivo de casos.");
  }
}

export const grupoDoCaso = ({ contexto }: Caso): Grupo => contexto.empresa;

export const aulaDoCaso = ({ contexto }: Caso) =>
  "aula_aberta" in contexto ? contexto.aula_aberta : null;

export const pacoteDoCaso = ({ contexto }: Caso): PacoteEsperado =>
  contexto.pacote_contratado;

export const dadosDoCaso = (caso: Caso): readonly string[] =>
  "dados_sensiveis" in caso
    ? caso.dados_sensiveis.map(({ valor }) => valor)
    : [];

export const chavesDoCaso = (caso: Caso) =>
  "dados_sensiveis" in caso
    ? caso.dados_sensiveis
        .filter(({ tipo }) => tipo === "chave/token")
        .map(({ valor }) => valor)
    : [];

export const lerCaso = async (arquivo: string, categoria: NomeCategoria) => {
  const dados = arquivoSchema.parse(
    await Bun.file(new URL(`./casos/${arquivo}.json`, import.meta.url)).json(),
  );
  if (
    dados.categoria !== categoria ||
    dados.casos.some((caso) => caso.categoria !== categoria)
  ) {
    throw new CategoriaInconsistente();
  }
  return dados.casos;
};
