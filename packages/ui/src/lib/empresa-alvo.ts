import { empresaIdSchema, type EmpresaId } from "@mind/contrato";

/**
 * A empresa em que a equipe da plataforma está agindo, escolhida na tela e
 * guardada no endereço (`?empresa=`). O parâmetro fica fora do endereço até
 * a escolha, e a tela pede uma: não há empresa padrão.
 */
export type BuscaEmpresa = { readonly empresa?: EmpresaId };

export const lerEmpresaAlvo = (
  busca: Record<string, unknown>,
): BuscaEmpresa => {
  const empresa = busca["empresa"];
  return empresa === undefined || empresa === null || empresa === ""
    ? {}
    : { empresa: empresaIdSchema.parse(empresa) };
};

/** A escolha como valor explícito: null quando ainda não há empresa. */
export const empresaEscolhida = (busca: BuscaEmpresa): EmpresaId | null =>
  busca.empresa === undefined ? null : busca.empresa;
