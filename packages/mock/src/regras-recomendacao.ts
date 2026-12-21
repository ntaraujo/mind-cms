import { regrasRecomendacaoPorEmpresaSchema } from "@mind/contrato";

import type { ArquivosConteudo } from "./dados/catalogo";

export const carregarRegrasRecomendacao = (arquivos: ArquivosConteudo) => {
  const arquivo = arquivos.get("demonstracao/regras-recomendacao.json");
  if (arquivo === undefined)
    throw new Error("Arquivo de regras de recomendação ausente");
  return new Map(
    regrasRecomendacaoPorEmpresaSchema
      .parse(JSON.parse(arquivo))
      .map(({ empresaId, regras }) => [empresaId, regras]),
  );
};
