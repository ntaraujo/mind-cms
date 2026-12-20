import {
  empresaIdSchema,
  type EmpresaId,
  type LerBemEstarLigado,
  type ValorBemEstarLigado,
} from "@mind/contrato";

interface ConfiguracaoBemEstarMock {
  readonly padrao: ValorBemEstarLigado;
  readonly empresas: ReadonlyMap<EmpresaId, ValorBemEstarLigado>;
}

/** O padrão explícito e as sobrescritas fictícias pertencem a Configuração. */
const configuracaoDemonstracao: ConfiguracaoBemEstarMock = {
  padrao: { chave: "bemEstarLigado", valor: false },
  empresas: new Map([
    [
      empresaIdSchema.parse("empresa-lumen"),
      { chave: "bemEstarLigado", valor: true },
    ],
    [
      empresaIdSchema.parse("empresa-ponte"),
      { chave: "bemEstarLigado", valor: true },
    ],
  ]),
};

/** Resolve a chave da empresa sobre a camada padrão do contrato de Configuração. */
export const criarLeitorBemEstarLigadoMock =
  ({
    padrao,
    empresas,
  }: ConfiguracaoBemEstarMock = configuracaoDemonstracao): LerBemEstarLigado =>
  async ({ empresaId }) => {
    const sobrescrita = empresas.get(empresaId);
    return sobrescrita === undefined ? padrao : sobrescrita;
  };
