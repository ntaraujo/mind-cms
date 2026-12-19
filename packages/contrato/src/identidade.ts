import {
  contextoAutenticadoSchema,
  type ContextoAutenticado,
} from "./contexto";
import { rotaAutenticada } from "./rota";

export const sessaoAtualSchema = contextoAutenticadoSchema;
export type SessaoAtual = ContextoAutenticado;

export const identidadeContrato = {
  sessaoAtual: rotaAutenticada((base) => base.output(sessaoAtualSchema)),
};
