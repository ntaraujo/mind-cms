import { z } from "zod";

import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import {
  aulaIdSchema,
  blocoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
} from "./ids";
import { arquivoMidiaIdSchema } from "./midia";
import { rotaAutenticada } from "./rota";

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
  aulas: z.array(aulaResumoSchema).min(1).readonly(),
});
export type ModuloCurso = z.infer<typeof moduloCursoSchema>;

export const cursoDetalheSchema = cursoResumoSchema.extend({
  descricao: z.string().min(1),
  objetivos: z.array(z.string().min(1)).min(1).readonly(),
  modulos: z.array(moduloCursoSchema).min(1).readonly(),
});
export type CursoDetalhe = z.infer<typeof cursoDetalheSchema>;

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

/**
 * A aula é a lista de blocos na ordem em que o editor gravou. Cada bloco
 * tem id próprio, para o tutor apontar a fonte no ponto certo.
 */
const blocoTextoSchema = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("texto"),
  conteudo: textoRicoSchema,
});
const blocoVideoBase = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("video"),
  duracaoSegundos: z.int().positive(),
});
const blocoImagemBase = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("imagem"),
  descricao: z.string().min(1),
  legenda: z.string().min(1).nullable(),
});
const blocoCitacaoSchema = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("citacao"),
  texto: z.string().min(1),
  autoria: z.string().min(1),
});
const blocoApliqueSchema = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("aplique"),
  conteudo: textoRicoSchema,
});
const blocoReflitaSchema = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("reflita"),
  pergunta: z.string().min(1),
});
const blocoMaterialBase = z.strictObject({
  id: blocoIdSchema,
  tipo: z.literal("material"),
  titulo: z.string().min(1),
});

/** Referências da autoria: nenhuma URL temporária ou de Blob vai ao acervo. */
export const blocoAulaPersistidoSchema = z.discriminatedUnion("tipo", [
  blocoTextoSchema,
  blocoVideoBase.extend({
    arquivoId: arquivoMidiaIdSchema,
    legendaId: arquivoMidiaIdSchema,
  }),
  blocoImagemBase.extend({ arquivoId: arquivoMidiaIdSchema }),
  blocoCitacaoSchema,
  blocoApliqueSchema,
  blocoReflitaSchema,
  blocoMaterialBase.extend({ arquivoId: arquivoMidiaIdSchema }),
]);
export type BlocoAulaPersistido = z.infer<typeof blocoAulaPersistidoSchema>;

/** Projeção de leitura: somente URLs resolvidas para a sessão do aluno. */
export const blocoAulaSchema = z.discriminatedUnion("tipo", [
  blocoTextoSchema,
  blocoVideoBase.extend({
    url: z.string().min(1),
    legendasUrl: z.string().min(1),
  }),
  blocoImagemBase.extend({ url: z.string().min(1) }),
  blocoCitacaoSchema,
  blocoApliqueSchema,
  blocoReflitaSchema,
  blocoMaterialBase.extend({ url: z.string().min(1) }),
]);
export type BlocoAula = z.infer<typeof blocoAulaSchema>;

const aulaBase = z.strictObject({
  id: aulaIdSchema,
  titulo: z.string().min(1),
  duracaoMinutos: z.int().positive(),
});

const aulaComBlocos = <Bloco extends z.ZodType>(bloco: Bloco) => {
  const base = aulaBase.extend({ blocos: z.array(bloco).min(1).readonly() });
  return z.discriminatedUnion("tipo", [
    base.extend({ tipo: z.literal("texto") }),
    base.extend({ tipo: z.literal("video") }),
    base.extend({
      tipo: z.literal("ao_vivo"),
      encontro: eventoAoVivoResumoSchema,
    }),
  ]);
};

export const aulaPersistidaSchema = aulaComBlocos(blocoAulaPersistidoSchema);
export type AulaPersistida = z.infer<typeof aulaPersistidaSchema>;
export const aulaPublicadaSchema = aulaComBlocos(blocoAulaSchema);
export type AulaPublicada = z.infer<typeof aulaPublicadaSchema>;

export const aulaComContextoSchema = z.strictObject({
  aula: aulaPublicadaSchema,
  curso: z.strictObject({
    id: cursoIdSchema,
    titulo: z.string().min(1),
    jornada: jornadaSchema,
  }),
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
  catalogo: rotaAutenticada((base) =>
    base.output(
      z.strictObject({ jornadas: z.array(jornadaComCursosSchema).readonly() }),
    ),
  ),
  jornada: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ jornadaId: jornadaIdSchema }))
      .output(jornadaComCursosSchema),
  ),
  curso: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ cursoId: cursoIdSchema }))
      .output(
        z.strictObject({ curso: cursoDetalheSchema, jornada: jornadaSchema }),
      ),
  ),
  aula: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ aulaId: aulaIdSchema }))
      .output(aulaComContextoSchema),
  ),
};
