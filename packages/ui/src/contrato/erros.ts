import { ORPCError, safe } from "@orpc/client";

export type CodigoErroBase =
  | "NAO_AUTENTICADO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "ENTRADA_INVALIDA"
  | "ENTREGA_INDISPONIVEL"
  | "CONFLITO";

/**
 * A falha de uma chamada ao contrato, como valor. Os códigos de negócio vêm
 * separados, para a tela decidir por eles; qualquer outra falha (um erro que
 * a rota define só para si, um erro do servidor fora do contrato, a rede)
 * vem como `OUTRA_FALHA`, com o erro original, para a tela mostrar a causa.
 */
export type FalhaChamada =
  | {
      ok: false;
      codigo: CodigoErroBase;
      mensagem: string;
      erro: ORPCError<string, unknown>;
    }
  | {
      ok: false;
      codigo: "OUTRA_FALHA";
      mensagem: string;
      erro: Error;
    };

export type ResultadoChamada<T> = { ok: true; valor: T } | FalhaChamada;

/**
 * Chama o contrato e devolve o resultado como valor: nada é lançado adiante.
 * A falha traz o erro original, para a tela que não trata o código mostrá-lo
 * com a causa em vez de trocá-lo por um erro genérico.
 */
export const chamar = async <T>(
  promessa: Promise<T>,
): Promise<ResultadoChamada<T>> => {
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
      return { ok: false, codigo, mensagem: erro.message, erro };
    }
  }
  return { ok: false, codigo: "OUTRA_FALHA", mensagem: erro.message, erro };
};
