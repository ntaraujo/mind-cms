import type { ContextoInicialServico } from "@mind/contrato";

import { criarCapacidadeIndexacaoMock } from "./capacidade-indexacao";
import type { AcervoMock } from "./conteudo-dados";
import { criarIndiceTutorMock } from "./indice-tutor";
import type { SaidaEventos } from "./saida";
import { criarLeitorPublicacaoTutorMock } from "./tutor-leitura-publicada";

export const criarComposicaoIndiceTutorMock = (
  saida: SaidaEventos,
  publicacoesIniciais: AcervoMock["publicacoesIniciais"],
  legendas: Parameters<typeof criarIndiceTutorMock>[2],
  clienteDaTentativa: (
    contexto: ContextoInicialServico,
    autenticar: ReturnType<typeof criarCapacidadeIndexacaoMock>["autenticar"],
  ) => ReturnType<Parameters<typeof criarLeitorPublicacaoTutorMock>[0]>,
) => {
  const capacidade = criarCapacidadeIndexacaoMock(saida);
  const indice = criarIndiceTutorMock(
    criarLeitorPublicacaoTutorMock((contexto) =>
      clienteDaTentativa(contexto, capacidade.autenticar),
    ),
    publicacoesIniciais,
    legendas,
  );
  const cancelarInscricao = capacidade.registrar(indice.consumir);
  return {
    cancelarInscricao,
    buscarFontes: indice.buscarFontes,
    situacaoIndexacaoAula: indice.situacaoIndexacaoAula,
    falhasTranscricaoInicial: indice.falhasTranscricaoInicial,
    diagnosticosTranscricaoInicial: indice.diagnosticosTranscricaoInicial,
  };
};
