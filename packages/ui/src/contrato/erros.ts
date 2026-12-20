import { ORPCError, safe } from "@orpc/client";

export type CodigoErroBase =
  | "NAO_AUTENTICADO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "ENTRADA_INVALIDA"
  | "CONFLITO";

/** Os erros de negócio que as telas tratam, entre os que o contrato declara. */
export const ehCodigoBase = (codigo: unknown): codigo is CodigoErroBase =>
  codigo === "NAO_AUTENTICADO" ||
  codigo === "SEM_PERMISSAO" ||
  codigo === "NAO_ENCONTRADO" ||
  codigo === "ENTRADA_INVALIDA" ||
  codigo === "CONFLITO";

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
    if (ehCodigoBase(codigo)) {
      return { ok: false, codigo, mensagem: erro.message };
    }
  }
  throw erro;
};
