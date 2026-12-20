import { criarLeitorDoCatalogoElegivel } from "../../modulos/conteudo/catalogo-recomendacao";
import {
  criarLeitorDoPacoteDoAlunoAtivo,
  type ConsultarVinculoAtivoParaPacote,
} from "../../modulos/empresas/pacote-aluno";
import type { BancoComContexto } from "../banco/servico";
import type { IdentidadeServicoRecomendacao } from "@mind/contrato";

/** Composição interna, sem montar rota HTTP, fila ou Worker. */
export const comporCatalogoElegivelDaRecomendacao = (
  banco: BancoComContexto,
  ator: IdentidadeServicoRecomendacao,
  consultarVinculoAtivo: ConsultarVinculoAtivoParaPacote,
) =>
  criarLeitorDoCatalogoElegivel(
    banco,
    ator,
    criarLeitorDoPacoteDoAlunoAtivo(banco, ator, consultarVinculoAtivo),
  );
