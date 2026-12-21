import {
  regrasRecomendacaoPorEmpresaSchema,
  type EmpresaId,
  type RegraRecomendacao,
} from "@mind/contrato";

import { lerRegrasRecomendacao } from "./regras-recomendacao";

export const montarRegrasRecomendacao = async () =>
  regrasRecomendacaoPorEmpresaSchema.parse(
    JSON.parse(await lerRegrasRecomendacao()),
  );

export const carregarRegrasRecomendacao = async (
  gravar: (
    empresaId: EmpresaId,
    regras: readonly RegraRecomendacao[],
  ) => Promise<void>,
) => {
  const empresas = await montarRegrasRecomendacao();
  for (const { empresaId, regras } of empresas) await gravar(empresaId, regras);
};
