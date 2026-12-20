import { z } from "zod";

import {
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  type EmpresaId,
  type UsuarioId,
} from "./ids";
import { rotaAutenticada } from "./rota";

/** Uma concessão cobre um curso específico ou todos os cursos da jornada. */
export const pacoteContratadoSchema = z.strictObject({
  jornadas: z.array(jornadaIdSchema).readonly(),
  cursos: z.array(cursoIdSchema).readonly(),
});
export type PacoteContratado = z.infer<typeof pacoteContratadoSchema>;

/** Alvo de uma leitura interna, não uma sessão nem uma autorização por si só. */
export type AlvoPacoteAluno = {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
};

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
  existe: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ empresaId: empresaIdSchema }))
      .output(z.boolean()),
  ),
  listar: rotaAutenticada((base) =>
    base.output(z.array(empresaSchema).readonly()),
  ),
  criar: rotaAutenticada((base) =>
    base.input(novaEmpresaSchema).output(empresaSchema),
  ),
  alterarPacote: rotaAutenticada((base) =>
    base.input(alterarPacoteSchema).output(pacoteContratadoSchema),
  ),
  alterarRetencao: rotaAutenticada((base) =>
    base.input(alterarRetencaoSchema).output(retencaoEmpresaSchema),
  ),
  configuracao: rotaAutenticada((base) =>
    base.input(z.undefined()).output(configuracaoEmpresaSchema),
  ),
  propria: rotaAutenticada((base) => base.output(empresaSchema)),
};

export const empresaCriadaPayloadSchema = empresaSchema;
export const pacoteAlteradoPayloadSchema = alterarPacoteSchema;
