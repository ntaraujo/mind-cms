import { ORPCError } from "@orpc/client";

import { chamar, type CodigoErroBase } from "@/contrato/erros";

/**
 * Para ações da tela (salvar, criar, publicar): além dos erros de negócio
 * que `chamar` separa, qualquer outra falha também volta como resultado,
 * para o botão sair do "enviando" e a tela mostrar a causa. Nada é tentado
 * de novo nem escondido.
 */
export const enviarFormulario = async <T>(
  promessa: Promise<T>,
): Promise<
  | { ok: true; valor: T }
  | { ok: false; codigo: CodigoErroBase | "FALHA"; mensagem: string }
> => {
  try {
    return await chamar(promessa);
  } catch (erro) {
    if (erro instanceof ORPCError && erro.code === "BAD_REQUEST") {
      return {
        ok: false,
        codigo: "FALHA",
        mensagem: "algum campo não foi aceito; confira os valores",
      };
    }
    return {
      ok: false,
      codigo: "FALHA",
      mensagem: erro instanceof Error ? erro.message : String(erro),
    };
  }
};
