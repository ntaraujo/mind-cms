import { ORPCError, safe } from "@orpc/client";

export type CodigoErroBase =
  | "NAO_AUTENTICADO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "ENTRADA_INVALIDA"
  | "ENTREGA_INDISPONIVEL"
  | "CONFLITO";

/**
 * Chama o contrato e separa os erros de negócio que a tela trata. Qualquer
 * outro erro sobe sem alteração para a tela de erro da rota.
 */
export const chamar = async <T>(
  promessa: Promise<T>,
): Promise<
  | { ok: true; valor: T }
  | { ok: false; codigo: CodigoErroBase; mensagem: string }
> => {
  const [erro, valor] = await safe(promessa);
  if (erro === null) return { ok: true, valor };
  if (erro instanceof ORPCError && erro.defined) {
    const codigo: unknown = erro.code;
    if (
      codigo === "NAO_AUTENTICADO" ||
      codigo === "SEM_PERMISSAO" ||
      codigo === "NAO_ENCONTRADO" ||
      codigo === "ENTRADA_INVALIDA" ||
      codigo === "ENTREGA_INDISPONIVEL" ||
      codigo === "CONFLITO"
    ) {
      return { ok: false, codigo, mensagem: erro.message };
    }
  }
  throw erro;
};
