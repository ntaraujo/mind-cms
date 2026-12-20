import { criarLeitorDoCatalogoElegivel } from "../../modulos/conteudo/catalogo-recomendacao";
import {
  criarLeitorDoPacoteDoAlunoAtivo,
  type ConsultarVinculoAtivoParaPacote,
} from "../../modulos/empresas/pacote-aluno";
import type { BancoComContexto } from "../banco/servico";

/** Composição interna, sem montar rota HTTP, fila ou Worker. */
export const comporCatalogoElegivelDaRecomendacao = (
  banco: BancoComContexto,
  consultarVinculoAtivo: ConsultarVinculoAtivoParaPacote,
) =>
  criarLeitorDoCatalogoElegivel(
    banco,
    criarLeitorDoPacoteDoAlunoAtivo(banco, consultarVinculoAtivo),
  );
