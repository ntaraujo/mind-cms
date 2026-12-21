import { ORPCError, safe } from "@orpc/client";

import { executar, type Resultado } from "@/lib/chamada";

/** Um erro que a própria rota declara no contrato, além dos erros base. */
export type FalhaDoContrato<C extends string> = {
  readonly ok: false;
  readonly codigo: C;
  readonly mensagem: string;
};

/**
 * Como `executar`, mas separa os erros que a rota declara no contrato (por
 * exemplo `AUDITORIA_INDISPONIVEL`), para a tela dizer exatamente o que
 * aconteceu. Qualquer outro erro chega como em `executar`, sem alteração.
 */
export const executarComCodigos = async <T, const C extends string>(
  codigos: readonly C[],
  chamada: (sinal: AbortSignal) => Promise<T>,
): Promise<Resultado<T> | FalhaDoContrato<C>> => {
  const feitas: Promise<T>[] = [];
  const resultado = await executar((sinal) => {
    const promessa = chamada(sinal);
    feitas.push(promessa);
    return promessa;
  });
  if (resultado.ok || resultado.codigo !== "FALHA") return resultado;
  const [feita] = feitas;
  if (feita === undefined) return resultado;
  // A promessa já terminou com erro: ler de novo só recupera o mesmo erro.
  const [erro] = await safe(feita);
  if (!(erro instanceof ORPCError) || !erro.defined) return resultado;
  const codigo = codigos.find((item) => item === erro.code);
  if (codigo === undefined) return resultado;
  return { ok: false, codigo, mensagem: erro.message };
};
