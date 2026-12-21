import { Data, Effect } from "effect";
import type { Empresa, EmpresaId } from "@mind/contrato";

import {
  empresas,
  pacotesContratados,
  politicasRetencao,
} from "../../servidor/modulos/empresas/schema";
import { gravarRegrasDaCarga } from "../../servidor/modulos/recomendacao/carga";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";
import type { montarHistoriaDemonstracao } from "./historia";

export class RegrasDaEmpresaAusentes extends Data.TaggedError(
  "RegrasDaEmpresaAusentes",
)<{
  readonly empresaId: EmpresaId;
}> {}

export const carregarEmpresaDemonstracao = (
  tx: TransacaoComContexto,
  empresa: Empresa,
  configuracoes: Awaited<
    ReturnType<typeof montarHistoriaDemonstracao>
  >["regras"],
) =>
  Effect.gen(function* () {
    const empresaId = empresa.id;
    const configuracao = configuracoes.find(
      (item) => item.empresaId === empresaId,
    );
    if (configuracao === undefined)
      return yield* new RegrasDaEmpresaAusentes({ empresaId });
    yield* tx.consultas
      .insert(empresas)
      .values({ empresaId, nome: empresa.nome });
    yield* tx.consultas
      .insert(pacotesContratados)
      .values({ empresaId, ...empresa.pacote });
    yield* tx.consultas
      .insert(politicasRetencao)
      .values({ empresaId, ...empresa.retencao });
    yield* gravarRegrasDaCarga(tx, empresaId, configuracao.regras);
  });
