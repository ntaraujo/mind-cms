import { z } from "zod";

import { cursoIdSchema, empresaIdSchema, jornadaIdSchema } from "./ids";
import { rotaAutenticada, rotaServico } from "./rota";

/** Uma concessão cobre um curso específico ou todos os cursos da jornada. */
export const pacoteContratadoSchema = z.strictObject({
  jornadas: z.array(jornadaIdSchema).readonly(),
  cursos: z.array(cursoIdSchema).readonly(),
});
export type PacoteContratado = z.infer<typeof pacoteContratadoSchema>;

export const retencaoEmpresaSchema = z.strictObject({
  conversasTutorDias: z.int32().positive(),
});
export type RetencaoEmpresa = z.infer<typeof retencaoEmpresaSchema>;

export const configuracaoEmpresaSchema = z.strictObject({
  pacote: pacoteContratadoSchema,
  retencao: retencaoEmpresaSchema,
});
export type ConfiguracaoEmpresa = z.infer<typeof configuracaoEmpresaSchema>;

const novaEmpresaSchema = configuracaoEmpresaSchema.extend({
  nome: z.string().trim().min(1),
});
export type NovaEmpresa = z.infer<typeof novaEmpresaSchema>;

export const empresaSchema = novaEmpresaSchema.extend({
  id: empresaIdSchema,
});
export type Empresa = z.infer<typeof empresaSchema>;

const alterarPacoteSchema = z.strictObject({
  empresaId: empresaIdSchema,
  pacote: pacoteContratadoSchema,
});

const alterarRetencaoSchema = z.strictObject({
  empresaId: empresaIdSchema,
  retencao: retencaoEmpresaSchema,
});

export const empresasContrato = {
  pacoteVigentePorFato: rotaServico(
    {
      recurso: "empresas.pacoteVigentePorFato",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.input(z.undefined()).output(pacoteContratadoSchema),
  ),
  existe: rotaAutenticada(
    {
      recurso: "empresas.existe",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(z.strictObject({ empresaId: empresaIdSchema }))
        .output(z.boolean()),
  ),
  listar: rotaAutenticada(
    {
      recurso: "empresas.listar",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.output(z.array(empresaSchema).readonly()),
  ),
  criar: rotaAutenticada(
    { recurso: "empresas.criar", negativa: "dominio", leitura: "nao-sensivel" },
    (base) => base.input(novaEmpresaSchema).output(empresaSchema),
  ),
  alterarPacote: rotaAutenticada(
    {
      recurso: "empresas.alterarPacote",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.input(alterarPacoteSchema).output(pacoteContratadoSchema),
  ),
  alterarRetencao: rotaAutenticada(
    {
      recurso: "empresas.alterarRetencao",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.input(alterarRetencaoSchema).output(retencaoEmpresaSchema),
  ),
  configuracao: rotaAutenticada(
    {
      recurso: "empresas.configuracao",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.input(z.undefined()).output(configuracaoEmpresaSchema),
  ),
  propria: rotaAutenticada(
    {
      recurso: "empresas.propria",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.output(empresaSchema),
  ),
};

export const empresaCriadaPayloadSchema = empresaSchema;
export const pacoteAlteradoPayloadSchema = alterarPacoteSchema;
