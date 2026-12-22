import { z } from "zod";

import {
  aulaPersistidaSchema,
  cursoDetalheSchema,
  jornadaSchema,
  moduloCursoSchema,
  textoRicoSchema,
} from "./conteudo";
import {
  aulaIdSchema,
  cursoIdSchema,
  documentoApoioIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  versaoConteudoIdSchema,
} from "./ids";
import { paginaPorIdEntradaSchema, paginaPorIdSchema } from "./paginacao";
import { rotaAutenticada } from "./rota";

export const dadosJornadaSchema = jornadaSchema.omit({ id: true });
export const dadosCursoSchema = cursoDetalheSchema.omit({
  id: true,
  totalAulas: true,
  tipos: true,
  modulos: true,
  encontro: true,
});
export const dadosModuloSchema = moduloCursoSchema.omit({
  id: true,
  posicao: true,
  aulas: true,
});
const [aulaTexto, aulaVideo, aulaAoVivo] = aulaPersistidaSchema.options;
export const dadosAulaSchema = z.discriminatedUnion("tipo", [
  aulaTexto.omit({ id: true }),
  aulaVideo.omit({ id: true }),
  aulaAoVivo.omit({ id: true }),
]);
export const dadosDocumentoApoioSchema = z.strictObject({
  tipo: z.enum(["faq", "glossario", "politica", "protocolo_crise"]),
  titulo: z.string().min(1),
  conteudo: textoRicoSchema,
});
export const documentoApoioSchema = dadosDocumentoApoioSchema.extend({
  id: documentoApoioIdSchema,
});

const jornadaId = z.strictObject({ jornadaId: jornadaIdSchema });
const cursoId = z.strictObject({ cursoId: cursoIdSchema });
const moduloId = z.strictObject({ moduloId: moduloIdSchema });
const aulaId = z.strictObject({ aulaId: aulaIdSchema });
const documentoId = z.strictObject({ documentoId: documentoApoioIdSchema });
const versaoId = z.strictObject({ versaoId: versaoConteudoIdSchema });

const cursoEditor = z.strictObject({
  id: cursoIdSchema,
  rascunho: dadosCursoSchema,
  publicado: dadosCursoSchema.nullable(),
});
const moduloEditor = dadosModuloSchema.extend({
  id: moduloIdSchema,
  cursoId: cursoIdSchema,
  posicao: z.int().positive(),
});
const aulaEditor = z.strictObject({
  id: aulaIdSchema,
  moduloId: moduloIdSchema,
  posicao: z.int().positive(),
  rascunho: aulaPersistidaSchema,
  publicada: aulaPersistidaSchema.nullable(),
  versaoPublicadaId: versaoConteudoIdSchema.nullable(),
});
const documentoEditor = z.strictObject({
  id: documentoApoioIdSchema,
  rascunho: dadosDocumentoApoioSchema,
  publicado: dadosDocumentoApoioSchema.nullable(),
});
const semRetorno = z.void();

export const paginaJornadasEntradaSchema =
  paginaPorIdEntradaSchema(jornadaIdSchema);
export const paginaCursosEntradaSchema = paginaPorIdEntradaSchema(
  cursoIdSchema,
).extend({ jornadaId: jornadaIdSchema.nullable() });
export const paginaCursosEditorSchema = paginaPorIdSchema(
  cursoEditor,
  cursoIdSchema,
);

const rota = <
  N extends `conteudoGestao.${string}` | `conteudoVersoes.${string}`,
  I extends z.ZodType,
  O extends z.ZodType,
>(
  recurso: N,
  input: I,
  output: O,
) =>
  rotaAutenticada(
    { recurso, negativa: "borda", leitura: "nao-sensivel" },
    (base) => base.input(input).output(output),
  );
const listar = <N extends `conteudoGestao.${string}`, O extends z.ZodType>(
  recurso: N,
  output: O,
) =>
  rotaAutenticada(
    { recurso, negativa: "borda", leitura: "nao-sensivel" },
    (base) => base.output(z.array(output).readonly()),
  );

export const conteudoGestaoContrato = {
  /** As jornadas pela ordem do id, uma página por vez. */
  listarJornadas: rota(
    "conteudoGestao.listarJornadas",
    paginaJornadasEntradaSchema,
    paginaPorIdSchema(jornadaSchema, jornadaIdSchema),
  ),
  criarJornada: rota(
    "conteudoGestao.criarJornada",
    dadosJornadaSchema,
    jornadaSchema,
  ),
  editarJornada: rota(
    "conteudoGestao.editarJornada",
    jornadaId.extend({ dados: dadosJornadaSchema }),
    jornadaSchema,
  ),
  excluirJornada: rota("conteudoGestao.excluirJornada", jornadaId, semRetorno),

  /**
   * Os cursos do editor pela ordem do id, uma página por vez; com
   * `jornadaId`, só os cursos daquela jornada.
   */
  listarCursos: rota(
    "conteudoGestao.listarCursos",
    paginaCursosEntradaSchema,
    paginaCursosEditorSchema,
  ),
  criarCurso: rota("conteudoGestao.criarCurso", dadosCursoSchema, cursoEditor),
  editarCurso: rota(
    "conteudoGestao.editarCurso",
    cursoId.extend({ dados: dadosCursoSchema }),
    cursoEditor,
  ),
  publicarCurso: rota("conteudoGestao.publicarCurso", cursoId, cursoEditor),
  excluirCurso: rota("conteudoGestao.excluirCurso", cursoId, semRetorno),

  listarModulos: rota(
    "conteudoGestao.listarModulos",
    cursoId,
    z.array(moduloEditor).readonly(),
  ),
  criarModulo: rota(
    "conteudoGestao.criarModulo",
    cursoId.extend({ dados: dadosModuloSchema }),
    moduloEditor,
  ),
  editarModulo: rota(
    "conteudoGestao.editarModulo",
    moduloId.extend({ dados: dadosModuloSchema }),
    moduloEditor,
  ),
  excluirModulo: rota("conteudoGestao.excluirModulo", moduloId, semRetorno),
  reordenarModulos: rota(
    "conteudoGestao.reordenarModulos",
    cursoId.extend({ ids: z.array(moduloIdSchema).readonly() }),
    semRetorno,
  ),

  listarAulas: rota(
    "conteudoGestao.listarAulas",
    moduloId,
    z.array(aulaEditor).readonly(),
  ),
  criarAula: rota(
    "conteudoGestao.criarAula",
    moduloId.extend({ dados: dadosAulaSchema }),
    aulaEditor,
  ),
  salvarRascunho: rota(
    "conteudoGestao.salvarRascunho",
    aulaId.extend({ dados: dadosAulaSchema }),
    aulaEditor,
  ),
  publicarAula: rota("conteudoGestao.publicarAula", aulaId, versaoId),
  excluirAula: rota("conteudoGestao.excluirAula", aulaId, semRetorno),
  reordenarAulas: rota(
    "conteudoGestao.reordenarAulas",
    moduloId.extend({ ids: z.array(aulaIdSchema).readonly() }),
    semRetorno,
  ),

  listarDocumentos: listar("conteudoGestao.listarDocumentos", documentoEditor),
  criarDocumento: rota(
    "conteudoGestao.criarDocumento",
    dadosDocumentoApoioSchema,
    documentoEditor,
  ),
  editarDocumento: rota(
    "conteudoGestao.editarDocumento",
    documentoId.extend({ dados: dadosDocumentoApoioSchema }),
    documentoEditor,
  ),
  publicarDocumento: rota(
    "conteudoGestao.publicarDocumento",
    documentoId,
    versaoId,
  ),
  excluirDocumento: rota(
    "conteudoGestao.excluirDocumento",
    documentoId,
    semRetorno,
  ),
};

export const versaoAulaPublicadaRefSchema = aulaId.extend(versaoId.shape);
export const versaoDocumentoPublicadoRefSchema = documentoId.extend(
  versaoId.shape,
);
export const fontesPublicadasSchema = z.strictObject({
  aulas: z.array(versaoAulaPublicadaRefSchema.extend(cursoId.shape)).readonly(),
  documentos: z.array(versaoDocumentoPublicadoRefSchema).readonly(),
});
export const conteudoVersoesContrato = {
  aula: rota(
    "conteudoVersoes.aula",
    versaoAulaPublicadaRefSchema,
    aulaPersistidaSchema,
  ),
  documento: rota(
    "conteudoVersoes.documento",
    versaoDocumentoPublicadoRefSchema,
    documentoApoioSchema,
  ),
  fontesAutorizadas: rotaAutenticada(
    {
      recurso: "conteudoVersoes.fontesAutorizadas",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.output(fontesPublicadasSchema),
  ),
};

export type DadosJornada = z.infer<typeof dadosJornadaSchema>;
export type DadosCurso = z.infer<typeof dadosCursoSchema>;
export type DadosAula = z.infer<typeof dadosAulaSchema>;
export type DadosModulo = z.infer<typeof dadosModuloSchema>;
export type DadosDocumentoApoio = z.infer<typeof dadosDocumentoApoioSchema>;
export type CursoEditor = z.infer<typeof cursoEditor>;
export type PaginaCursosEditor = z.infer<typeof paginaCursosEditorSchema>;
export type PaginaJornadasEntrada = z.infer<typeof paginaJornadasEntradaSchema>;
export type PaginaCursosEntrada = z.infer<typeof paginaCursosEntradaSchema>;
export type ModuloEditor = z.infer<typeof moduloEditor>;
export type AulaEditor = z.infer<typeof aulaEditor>;
export type DocumentoEditor = z.infer<typeof documentoEditor>;
export type DocumentoApoio = z.infer<typeof documentoApoioSchema>;

export const aulaPublicadaParaIndiceSchema = z.strictObject({
  aula: aulaPersistidaSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema.nullable(),
});
export const publicacaoAtualAulaParaIndiceSchema =
  aulaPublicadaParaIndiceSchema.extend(versaoId.shape);
export const publicacaoAtualDocumentoParaIndiceSchema = versaoId.extend({
  documento: documentoApoioSchema,
});
export type VersaoAulaPublicadaRef = z.infer<
  typeof versaoAulaPublicadaRefSchema
>;
export type VersaoDocumentoPublicadoRef = z.infer<
  typeof versaoDocumentoPublicadoRefSchema
>;
export type AulaPublicadaParaIndice = z.infer<
  typeof aulaPublicadaParaIndiceSchema
>;
export type PublicacaoAtualAulaParaIndice = z.infer<
  typeof publicacaoAtualAulaParaIndiceSchema
>;
export type PublicacaoAtualDocumentoParaIndice = z.infer<
  typeof publicacaoAtualDocumentoParaIndiceSchema
>;
export type FontesPublicadas = z.infer<typeof fontesPublicadasSchema>;
