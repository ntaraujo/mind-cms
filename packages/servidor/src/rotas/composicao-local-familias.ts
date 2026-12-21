import type { WorkerEnv } from "../../../../alchemy.run";
import { criarComposicaoAgregadosBemEstar } from "./composicao-agregados";
import { criarModeloRecomendacao } from "./recomendacao-modelo";
import {
  criarAgendaRetencaoTutor,
  criarLeituraRetencaoTutor,
} from "./tutor-retencao";

export const criarComposicaoLocalFamilias = (
  resolver: Parameters<typeof criarComposicaoAgregadosBemEstar>[0],
  abrirBanco: Parameters<typeof criarComposicaoAgregadosBemEstar>[1],
  clienteEmpresas: Parameters<typeof criarLeituraRetencaoTutor>[0],
  ia: WorkerEnv["IA_TUTOR"],
  agenda: WorkerEnv["AGENDA"],
) => ({
  bemEstar: {
    agregados: criarComposicaoAgregadosBemEstar(resolver, abrirBanco),
  },
  recomendacao: { modelo: criarModeloRecomendacao(ia) },
  tutor: {
    ...criarLeituraRetencaoTutor(clienteEmpresas),
    cancelarRetencao: criarAgendaRetencaoTutor(agenda).cancelarRetencao,
  },
});
