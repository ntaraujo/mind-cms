import { z } from "zod";

import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import { arquivoMidiaIdSchema } from "./midia";
import {
  aulaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";
import {
  cursoPublicadoProgressoSchema,
  jornadaPublicadaProgressoSchema,
} from "./progresso";

/** Os três pilares da Mind. O pilar dá a cor da jornada em toda a interface. */
export const pilarSchema = z.enum(["flow", "focus", "mastery"]);
export type Pilar = z.infer<typeof pilarSchema>;

export const jornadaSchema = z.strictObject({
  id: jornadaIdSchema,
  pilar: pilarSchema,
  nome: z.string().min(1),
  tema: z.string().min(1),
  descricao: z.string().min(1),
});
export type Jornada = z.infer<typeof jornadaSchema>;

export const tipoAulaSchema = z.enum(["texto", "video", "ao_vivo"]);
export type TipoAula = z.infer<typeof tipoAulaSchema>;

export const cursoResumoSchema = z.strictObject({
  id: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  subtitulo: z.string().min(1),
  duracaoMinutos: z.int().positive(),
  totalAulas: z.int().positive(),
  tipos: z.array(tipoAulaSchema).min(1).readonly(),
  /** Live ou sessão presencial ligada ao curso, quando há uma agendada. */
  encontro: eventoAoVivoResumoSchema.nullable(),
});
export type CursoResumo = z.infer<typeof cursoResumoSchema>;

export const aulaResumoSchema = z.strictObject({
  id: aulaIdSchema,
  titulo: z.string().min(1),
  tipo: tipoAulaSchema,
  duracaoMinutos: z.int().positive(),
});
export type AulaResumo = z.infer<typeof aulaResumoSchema>;

export const moduloCursoSchema = z.strictObject({
  id: moduloIdSchema,
  posicao: z.int().positive(),
  titulo: z.string().min(1),
  aulas: z
    .array(
      aulaResumoSchema.extend({
        duracaoSegundos: z.int().positive().nullable(),
      }),
    )
    .min(1)
    .readonly(),
});
export type ModuloCurso = z.infer<typeof moduloCursoSchema>;

export const cursoDetalheSchema = cursoResumoSchema.extend({
  descricao: z.string().min(1),
  objetivos: z.array(z.string().min(1)).min(1).readonly(),
  modulos: z.array(moduloCursoSchema).min(1).readonly(),
});
export type CursoDetalhe = z.infer<typeof cursoDetalheSchema>;

const filtroCursoSchema = z.union([
  z.strictObject({ cursoId: cursoIdSchema }),
  z.strictObject({ aulaId: aulaIdSchema }),
]);
export type FiltroCurso = z.infer<typeof filtroCursoSchema>;

/** Um pedaço de texto com as marcas do editor. */
export const trechoSchema = z.strictObject({
  texto: z.string().min(1),
  negrito: z.boolean(),
  italico: z.boolean(),
});
export type Trecho = z.infer<typeof trechoSchema>;

const linhaSchema = z.array(trechoSchema).min(1).readonly();

/** Texto rico como o editor em blocos grava: parágrafos, títulos e listas. */
export const noTextoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("paragrafo"), trechos: linhaSchema }),
  z.strictObject({
    tipo: z.literal("titulo"),
    nivel: z.union([z.literal(2), z.literal(3)]),
    trechos: linhaSchema,
  }),
  z.strictObject({
    tipo: z.literal("lista"),
    ordenada: z.boolean(),
    itens: z.array(linhaSchema).min(1).readonly(),
  }),
]);
export type NoTexto = z.infer<typeof noTextoSchema>;

export const textoRicoSchema = z.array(noTextoSchema).min(1).readonly();
export type TextoRico = z.infer<typeof textoRicoSchema>;

export const leituraMidiaAulaSchema = z.discriminatedUnion("situacao", [
  z.strictObject({ situacao: z.literal("disponivel"), url: z.string().min(1) }),
  z.strictObject({ situacao: z.literal("falhou"), codigo: z.string().min(1) }),
]);
export type LeituraMidiaAula = z.infer<typeof leituraMidiaAulaSchema>;

/**
 * A aula é a lista de blocos na ordem em que o editor gravou. Cada bloco
 * tem id próprio, para o tutor apontar a fonte no ponto certo.
 */
export const blocoAulaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("texto"),
    conteudo: textoRicoSchema,
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("video"),
    url: leituraMidiaAulaSchema,
    legendasUrl: leituraMidiaAulaSchema,
    duracaoSegundos: z.int().positive(),
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("imagem"),
    url: leituraMidiaAulaSchema,
    descricao: z.string().min(1),
    legenda: z.string().min(1).nullable(),
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("citacao"),
    texto: z.string().min(1),
    autoria: z.string().min(1),
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("aplique"),
    conteudo: textoRicoSchema,
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("reflita"),
    pergunta: z.string().min(1),
  }),
  z.strictObject({
    id: blocoIdSchema,
    tipo: z.literal("material"),
    titulo: z.string().min(1),
    url: leituraMidiaAulaSchema,
  }),
]);
export type BlocoAula = z.infer<typeof blocoAulaSchema>;

const [
  blocoTexto,
  blocoVideo,
  blocoImagem,
  blocoCitacao,
  blocoAplique,
  blocoReflita,
  blocoMaterial,
] = blocoAulaSchema.options;

export const blocoAulaPersistidoSchema = z.discriminatedUnion("tipo", [
  blocoTexto,
  blocoVideo.omit({ url: true, legendasUrl: true }).extend({
    arquivoId: arquivoMidiaIdSchema,
    legendaId: arquivoMidiaIdSchema,
  }),
  blocoImagem.omit({ url: true }).extend({ arquivoId: arquivoMidiaIdSchema }),
  blocoCitacao,
  blocoAplique,
  blocoReflita,
  blocoMaterial.omit({ url: true }).extend({ arquivoId: arquivoMidiaIdSchema }),
]);
export type BlocoAulaPersistido = z.infer<typeof blocoAulaPersistidoSchema>;

const aulaPublicadaBase = z.strictObject({
  id: aulaIdSchema,
  titulo: z.string().min(1),
  duracaoMinutos: z.int().positive(),
  blocos: z.array(blocoAulaSchema).min(1).readonly(),
});

export const aulaPublicadaSchema = z.discriminatedUnion("tipo", [
  aulaPublicadaBase.extend({ tipo: z.literal("texto") }),
  aulaPublicadaBase.extend({ tipo: z.literal("video") }),
  aulaPublicadaBase.extend({
    tipo: z.literal("ao_vivo"),
    encontro: eventoAoVivoResumoSchema,
  }),
]);
export type AulaPublicada = z.infer<typeof aulaPublicadaSchema>;

const aulaPersistidaBase = aulaPublicadaBase.extend({
  blocos: z.array(blocoAulaPersistidoSchema).min(1).readonly(),
});
export const aulaPersistidaSchema = z.discriminatedUnion("tipo", [
  aulaPersistidaBase.extend({ tipo: z.literal("texto") }),
  aulaPersistidaBase.extend({ tipo: z.literal("video") }),
  aulaPersistidaBase.extend({
    tipo: z.literal("ao_vivo"),
    encontro: eventoAoVivoResumoSchema,
  }),
]);
export type AulaPersistida = z.infer<typeof aulaPersistidaSchema>;

export const aulaComContextoSchema = z.strictObject({
  aula: aulaPublicadaSchema,
  /** O curso da aula com os módulos, para o sumário ao lado da aula. */
  curso: cursoDetalheSchema
    .pick({ id: true, titulo: true, modulos: true })
    .extend({ jornada: jornadaSchema }),
  modulo: z.strictObject({
    id: moduloIdSchema,
    titulo: z.string().min(1),
    posicao: z.int().positive(),
  }),
  anterior: aulaResumoSchema.nullable(),
  proxima: aulaResumoSchema.nullable(),
});
export type AulaComContexto = z.infer<typeof aulaComContextoSchema>;

export const jornadaComCursosSchema = z.strictObject({
  jornada: jornadaSchema,
  cursos: z.array(cursoResumoSchema).readonly(),
});
export type JornadaComCursos = z.infer<typeof jornadaComCursosSchema>;

/** Leituras do aluno; tudo já filtrado pelo pacote da empresa. */
export const conteudoContrato = {
  catalogo: rotaAutenticada(
    {
      recurso: "conteudo.catalogo",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.output(
        z.strictObject({
          jornadas: z.array(jornadaComCursosSchema).readonly(),
        }),
      ),
  ),
  jornada: rotaAutenticada(
    { recurso: "conteudo.jornada", negativa: "borda", leitura: "nao-sensivel" },
    (base) =>
      base
        .input(z.strictObject({ jornadaId: jornadaIdSchema }))
        .output(jornadaComCursosSchema),
  ),
  jornadaParaConclusao: rotaAutenticada(
    {
      recurso: "conteudo.jornadaParaConclusao",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(z.strictObject({ jornadaId: jornadaIdSchema }))
        .output(jornadaPublicadaProgressoSchema),
  ),
  /**
   * Os cursos publicados pedidos, numa leitura só, na forma que o Progresso
   * projeta; falha se algum não estiver visível, como `curso` falharia.
   */
  cursosParaProgresso: rotaAutenticada(
    {
      recurso: "conteudo.cursosParaProgresso",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(
          z.strictObject({
            cursosIds: z.array(cursoIdSchema).min(1).readonly(),
          }),
        )
        .output(z.array(cursoPublicadoProgressoSchema).readonly()),
  ),
  curso: rotaAutenticada(
    { recurso: "conteudo.curso", negativa: "borda", leitura: "nao-sensivel" },
    (base) =>
      base
        .input(filtroCursoSchema)
        .output(
          z.strictObject({ curso: cursoDetalheSchema, jornada: jornadaSchema }),
        ),
  ),
  aula: rotaAutenticada(
    { recurso: "conteudo.aula", negativa: "borda", leitura: "nao-sensivel" },
    (base) =>
      base
        .input(z.strictObject({ aulaId: aulaIdSchema }))
        .output(aulaComContextoSchema),
  ),
  atividades: rotaAutenticada(
    {
      recurso: "conteudo.atividades",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(
          z.strictObject({ aulasIds: z.array(aulaIdSchema).min(1).readonly() }),
        )
        .output(
          z
            .array(
              z.strictObject({
                aulaId: aulaIdSchema,
                cursoId: cursoIdSchema,
                perguntaReflexao: blocoReflita.shape.pergunta.nullable(),
                paragrafoAplicacao: z.string().min(1).nullable(),
              }),
            )
            .readonly(),
        ),
  ),
  autorizarMidia: rotaAutenticada(
    {
      recurso: "conteudo.autorizarMidia",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(
          z.strictObject({
            arquivosIds: z.array(arquivoMidiaIdSchema).readonly(),
          }),
        )
        .output(z.array(arquivoMidiaIdSchema).readonly()),
  ),
};
