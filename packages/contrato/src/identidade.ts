import { z } from "zod";

import { contextoAutenticadoSchema } from "./contexto";
import { rotaAutenticada, rotaPublica } from "./rota";

export const sessaoAtualSchema = z.strictObject({
  contexto: contextoAutenticadoSchema,
  nome: z.string().min(1),
  email: z.email(),
  empresaNome: z.string().min(1),
});
export type SessaoAtual = z.infer<typeof sessaoAtualSchema>;

export const credenciaisSchema = z.strictObject({
  email: z.email(),
  senha: z.string().min(1),
});
export type Credenciais = z.infer<typeof credenciaisSchema>;

export const identidadeContrato = {
  entrar: rotaPublica.input(credenciaisSchema).output(sessaoAtualSchema),
  sair: rotaAutenticada.output(z.null()),
  sessaoAtual: rotaAutenticada.output(sessaoAtualSchema),
};
