import { empresaIdSchema, type EmpresaId } from "@mind/contrato";

/**
 * A empresa em que a equipe da plataforma está agindo, escolhida na tela e
 * guardada no endereço. Sem escolha, a tela pede uma: não há empresa padrão.
 */
export interface BuscaEmpresa {
  readonly empresa: EmpresaId | null;
}

export const lerEmpresaAlvo = (
  busca: Record<string, unknown>,
): BuscaEmpresa => {
  const empresa = busca["empresa"];
  return {
    empresa:
      empresa === undefined || empresa === ""
        ? null
        : empresaIdSchema.parse(empresa),
  };
};
