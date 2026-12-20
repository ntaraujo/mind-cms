import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import {
  contextoAutenticadoSchema,
  papelSchema,
  type ContextoAutenticado,
} from "./contexto";
import { pedidoTitularIdSchema, usuarioIdSchema } from "./ids";
import { rotaAutenticada, rotaPublica } from "./rota";

export const sessaoAtualSchema = contextoAutenticadoSchema;
export type SessaoAtual = ContextoAutenticado;

export const removerTitularContrato = rotaAutenticada((base) =>
  base
    .input(z.strictObject({ pedidoId: pedidoTitularIdSchema }))
    .output(z.null()),
);
export type RemoverTitularCliente = ContractRouterClient<
  typeof removerTitularContrato
>;

export const credenciaisSchema = z.strictObject({
  email: z.email(),
  senha: z.string().min(1),
});
export type Credenciais = z.infer<typeof credenciaisSchema>;

/** Quem é a pessoa da sessão, como ela aparece para si mesma. */
export const perfilSchema = z.strictObject({
  nome: z.string().min(1),
  email: z.email(),
});
export type Perfil = z.infer<typeof perfilSchema>;

export const papelMembroEmpresaSchema = papelSchema.exclude(["plataforma"]);
export const membroDaEmpresaSchema = perfilSchema.extend({
  usuarioId: usuarioIdSchema,
  papeis: z.array(papelMembroEmpresaSchema).min(1).readonly(),
  cargo: z.string().min(1).nullable(),
});
export type MembroDaEmpresa = z.infer<typeof membroDaEmpresaSchema>;

export const identidadeContrato = {
  membrosDaEmpresa: rotaAutenticada((base) =>
    base.output(z.array(membroDaEmpresaSchema).readonly()),
  ),
  entrar: rotaPublica((base) =>
    base.input(credenciaisSchema).output(sessaoAtualSchema),
  ),
  sair: rotaAutenticada((base) => base.output(z.null())),
  sessaoAtual: rotaAutenticada((base) => base.output(sessaoAtualSchema)),
  perfil: rotaAutenticada((base) => base.output(perfilSchema)),
  /**
   * Pede o link de redefinição de senha. A resposta é a mesma exista ou não
   * a conta, para não revelar quem está cadastrado.
   */
  pedirRedefinicaoSenha: rotaPublica((base) =>
    base.input(z.strictObject({ email: z.email() })).output(z.null()),
  ),
};
