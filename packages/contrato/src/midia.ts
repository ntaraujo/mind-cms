import { Data } from "effect";
import { z } from "zod";

import { empresaIdSchema } from "./ids";
import { rotaAutenticada } from "./rota";

export const tipoMidiaSchema = z.enum([
  "video",
  "imagem",
  "anexo",
  "transcricao",
]);
export type TipoMidia = z.infer<typeof tipoMidiaSchema>;

export const arquivoMidiaIdSchema = z.string().min(1).brand<"ArquivoMidiaId">();
export type ArquivoMidiaId = z.infer<typeof arquivoMidiaIdSchema>;

export class FalhaEmissaoMidia extends Data.TaggedError("FalhaEmissaoMidia")<{
  readonly arquivoId: ArquivoMidiaId;
  readonly causa: unknown;
}> {}

export const nomeArquivoSchema = z.string().min(1);
export type NomeArquivo = z.infer<typeof nomeArquivoSchema>;

export const contentTypeSchema = z.string().min(1);
export type ContentType = z.infer<typeof contentTypeSchema>;

export const tamanhoBytesSchema = z.int().nonnegative();
export type TamanhoBytes = z.infer<typeof tamanhoBytesSchema>;

export const duracaoSegundosSchema = z.int32().nonnegative().nullable();
export type DuracaoSegundos = z.infer<typeof duracaoSegundosSchema>;

export const gravacaoDemonstracaoSchema = z.strictObject({
  arquivoId: arquivoMidiaIdSchema,
  legendaId: arquivoMidiaIdSchema,
  duracaoSegundos: duracaoSegundosSchema.unwrap().positive(),
});
export type GravacaoDemonstracao = z.infer<typeof gravacaoDemonstracaoSchema>;

export const arquivosMidiasDemonstracaoSchema = z
  .record(z.string(), nomeArquivoSchema)
  .transform((arquivos) => Object.entries(arquivos))
  .pipe(
    z.array(
      z.tuple([
        arquivoMidiaIdSchema,
        nomeArquivoSchema.refine(
          (nome) =>
            !/^[A-Za-z]:/.test(nome) &&
            !/[\\\x00-\x1f\x7f]/.test(nome) &&
            nome
              .split("/")
              .every(
                (parte) => parte !== "" && parte !== "." && parte !== "..",
              ),
          { error: "Caminho de arquivo inválido" },
        ),
      ]),
    ),
  )
  .transform((arquivos) => new Map(arquivos));

export const midiasDemonstracaoSchema = z
  .strictObject({
    gravacao: gravacaoDemonstracaoSchema,
    linkPassado: z.url({ protocol: /^https$/ }),
    linkFuturo: z.url({ protocol: /^https$/ }),
    arquivos: arquivosMidiasDemonstracaoSchema,
  })
  .refine((midias) => midias.arquivos.has(midias.gravacao.arquivoId), {
    path: ["gravacao", "arquivoId"],
    error: "Gravação ausente do mapa de arquivos",
  })
  .refine((midias) => midias.arquivos.has(midias.gravacao.legendaId), {
    path: ["gravacao", "legendaId"],
    error: "Legenda da gravação ausente do mapa de arquivos",
  });

export const validadeSegundosSchema = z.int().min(1).max(604800);
export type ValidadeSegundos = z.infer<typeof validadeSegundosSchema>;

export const escopoMidiaSchema = z.enum(["catalogo", "privada"]);
export type EscopoMidia = z.infer<typeof escopoMidiaSchema>;

export const pedirUrlUploadEntradaSchema = z.strictObject({
  nomeArquivo: nomeArquivoSchema,
  escopo: escopoMidiaSchema,
  contentType: contentTypeSchema,
});
export type PedirUrlUploadEntrada = z.infer<typeof pedirUrlUploadEntradaSchema>;

export const pedirUrlUploadSaidaSchema = z.strictObject({
  arquivoId: arquivoMidiaIdSchema,
  urlUpload: z.url(),
  cabecalhosUpload: z.strictObject({
    "content-type": contentTypeSchema,
    "if-none-match": z.literal("*"),
  }),
  expiraEm: z.iso.datetime(),
});
export type PedirUrlUploadSaida = z.infer<typeof pedirUrlUploadSaidaSchema>;

export const confirmarUploadEntradaSchema = z.strictObject({
  arquivoId: arquivoMidiaIdSchema,
  nomeArquivo: nomeArquivoSchema,
  escopo: escopoMidiaSchema,
  tipo: tipoMidiaSchema,
  tamanhoBytes: tamanhoBytesSchema,
  duracaoSegundos: duracaoSegundosSchema,
});
export type ConfirmarUploadEntrada = z.infer<
  typeof confirmarUploadEntradaSchema
>;

const registroBase = z.strictObject({
  id: arquivoMidiaIdSchema,
  tipo: tipoMidiaSchema,
  tamanhoBytes: tamanhoBytesSchema,
  duracaoSegundos: duracaoSegundosSchema,
  criadoEm: z.iso.datetime(),
});
export const registroArquivoMidiaSchema = z.discriminatedUnion("escopo", [
  registroBase.extend({ escopo: z.literal("catalogo"), empresaId: z.null() }),
  registroBase.extend({
    escopo: z.literal("privada"),
    empresaId: empresaIdSchema,
  }),
]);
export type RegistroArquivoMidia = z.infer<typeof registroArquivoMidiaSchema>;

export type DecisaoCatalogoMidia = "aprovada" | "negada";

export class AutorizacaoCatalogoIndisponivel extends Data.TaggedError(
  "AutorizacaoCatalogoIndisponivel",
)<{ readonly causa: unknown }> {}

export const pedirUrlLeituraEntradaSchema = z.strictObject({
  arquivoId: arquivoMidiaIdSchema,
  validadeSegundos: validadeSegundosSchema,
});
export type PedirUrlLeituraEntrada = z.infer<
  typeof pedirUrlLeituraEntradaSchema
>;

export const pedirUrlLeituraSaidaSchema = z.strictObject({
  urlLeitura: z.url(),
  expiraEm: z.iso.datetime(),
});
export type PedirUrlLeituraSaida = z.infer<typeof pedirUrlLeituraSaidaSchema>;

export const payloadMidiaEnviadaSchema = z.strictObject({
  arquivoId: arquivoMidiaIdSchema,
  tipo: tipoMidiaSchema,
  tamanhoBytes: tamanhoBytesSchema,
  duracaoSegundos: duracaoSegundosSchema,
});
export type PayloadMidiaEnviada = z.infer<typeof payloadMidiaEnviadaSchema>;

export const errosLeituraMidia = {
  AUTORIZACAO_CATALOGO_INDISPONIVEL: {
    status: 503,
    message: "Autorização do catálogo indisponível",
  },
};

export const verificarGravacaoSchema = z.strictObject({
  empresaId: empresaIdSchema,
  arquivoId: arquivoMidiaIdSchema,
});
export type VerificarGravacao = z.infer<typeof verificarGravacaoSchema>;

export const midiaContrato = {
  verificarGravacao: rotaAutenticada(
    {
      recurso: "midia.verificarGravacao",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.input(verificarGravacaoSchema).output(z.null()),
  ),
  pedirUrlUpload: rotaAutenticada(
    {
      recurso: "midia.pedirUrlUpload",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(pedirUrlUploadEntradaSchema).output(pedirUrlUploadSaidaSchema),
  ),
  confirmarUpload: rotaAutenticada(
    {
      recurso: "midia.confirmarUpload",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(confirmarUploadEntradaSchema)
        .output(registroArquivoMidiaSchema),
  ),
  pedirUrlLeitura: rotaAutenticada(
    {
      recurso: "midia.pedirUrlLeitura",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .errors(errosLeituraMidia)
        .input(pedirUrlLeituraEntradaSchema)
        .output(pedirUrlLeituraSaidaSchema),
  ),
};
