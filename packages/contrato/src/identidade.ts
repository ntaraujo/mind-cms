import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import {
  contextoAutenticadoSchema,
  contextoChaveApiSchema,
  type ContextoAutenticado,
} from "./contexto";
import { pedidoTitularIdSchema, usuarioIdSchema } from "./ids";
import { rotaAutenticada, rotaChaveApi, rotaPublica } from "./rota";

export const senhaMinima = 8;
export const senhaMaxima = 128;
export const nomeChaveApiMaximo = 100;
export const sessaoAtualSchema = contextoAutenticadoSchema;
export type SessaoAtual = ContextoAutenticado;

export const credenciaisSchema = z.strictObject({
  email: z.email(),
  senha: z.string().min(1).max(senhaMaxima),
});
export type Credenciais = z.infer<typeof credenciaisSchema>;

export const trocaSenhaSchema = z.strictObject({
  senhaAtual: credenciaisSchema.shape.senha,
  novaSenha: z.string().min(senhaMinima).max(senhaMaxima),
});
export type TrocaSenha = z.infer<typeof trocaSenhaSchema>;

export const cadastroAlunoSchema = credenciaisSchema.extend({
  nome: z.string().min(1),
  senha: trocaSenhaSchema.shape.novaSenha,
});
export type CadastroAluno = z.infer<typeof cadastroAlunoSchema>;

export const chaveApiIdSchema = z.string().min(1).brand<"ChaveApiId">();
export type ChaveApiId = z.infer<typeof chaveApiIdSchema>;
export const escoposChaveSchema = contextoChaveApiSchema.shape.escopos;
export const entradaChaveApiSchema = z.strictObject({
  nome: z.string().min(1).max(nomeChaveApiMaximo),
  escopos: escoposChaveSchema.unwrap().min(1).readonly(),
});
export type EntradaChaveApi = z.infer<typeof entradaChaveApiSchema>;

const chaveApiSchema = entradaChaveApiSchema.extend({ id: chaveApiIdSchema });
export type ChaveApi = z.infer<typeof chaveApiSchema>;
export const chaveApiCriadaSchema = chaveApiSchema.extend({
  chave: z.string().min(1),
});
export type ChaveApiCriada = z.infer<typeof chaveApiCriadaSchema>;

const modoAlunoSchema = z.strictObject({ ativo: z.boolean() });
export const removerTitularContrato = rotaAutenticada((base) =>
  base
    .input(z.strictObject({ pedidoId: pedidoTitularIdSchema }))
    .output(z.null()),
);

export type RemoverTitularCliente = ContractRouterClient<
  typeof removerTitularContrato
>;

/** Quem é a pessoa da sessão, como ela aparece para si mesma. */
export const perfilSchema = z.strictObject({
  nome: z.string().min(1),
  email: z.email(),
});
export type Perfil = z.infer<typeof perfilSchema>;

export const identidadeContrato = {
  cadastrarAluno: rotaAutenticada((base) =>
    base
      .input(cadastroAlunoSchema)
      .output(z.strictObject({ usuarioId: usuarioIdSchema })),
  ),
  removerTitular: removerTitularContrato,
  entrar: rotaPublica((base) =>
    base.input(credenciaisSchema).output(sessaoAtualSchema),
  ),
  sair: rotaAutenticada((base) => base.output(z.null())),
  sessaoAtual: rotaAutenticada((base) => base.output(sessaoAtualSchema)),
  trocarSenha: rotaAutenticada((base) =>
    base.input(trocaSenhaSchema).output(z.null()),
  ),
  modoAlunoAtual: rotaAutenticada((base) => base.output(modoAlunoSchema)),
  verComoAluno: rotaAutenticada((base) =>
    base.input(modoAlunoSchema).output(modoAlunoSchema),
  ),
  criarChaveApi: rotaAutenticada((base) =>
    base.input(entradaChaveApiSchema).output(chaveApiCriadaSchema),
  ),
  listarChavesApi: rotaAutenticada((base) =>
    base.output(z.array(chaveApiSchema)),
  ),
  revogarChaveApi: rotaAutenticada((base) =>
    base.input(z.strictObject({ id: chaveApiIdSchema })).output(z.null()),
  ),
  perfil: rotaAutenticada((base) => base.output(perfilSchema)),
  /**
   * Pede o link de redefinição de senha. A resposta é a mesma exista ou não
   * a conta, para não revelar quem está cadastrado.
   */
  pedirRedefinicaoSenha: rotaPublica((base) =>
    base.input(z.strictObject({ email: z.email() })).output(z.null()),
  ),
  chaveApiAtual: rotaChaveApi((base) => base.output(contextoChaveApiSchema)),
};
