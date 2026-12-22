import type { ContextoInicialServico } from "@mind/contrato";
import { createRouterClient } from "@orpc/server";

import { criarRotasPublicacaoServicoMock } from "./conteudo-publicacao-servico";
import type { AcervoMock } from "./conteudo-dados";
import {
  criarDefinidoresInternos,
  type criarNegacaoIndexacao,
  type ResolvedorContextos,
} from "./contexto";
import { criarRotasMidiaTutorServicoMock } from "./midia-tutor-servico";

export const criarClientePublicacaoTutorMock = (
  acervo: AcervoMock,
  resolver: ResolvedorContextos,
  autenticar: ResolvedorContextos["servico"],
  contexto: ContextoInicialServico,
  lerArquivoTutor: Parameters<typeof criarRotasMidiaTutorServicoMock>[2],
  negar: ReturnType<typeof criarNegacaoIndexacao>,
) => {
  const definidores = criarDefinidoresInternos({
    ...resolver,
    servico: autenticar,
  });
  const publicacao = criarRotasPublicacaoServicoMock(
    definidores,
    acervo,
    negar,
  );
  const cliente = createRouterClient(publicacao, { context: contexto });
  const midia = criarRotasMidiaTutorServicoMock(
    definidores,
    (context, signal) =>
      createRouterClient(publicacao, { context }).aulaAtual(
        undefined,
        signal === undefined ? {} : { signal },
      ),
    lerArquivoTutor,
    negar,
  );
  return {
    aulaAtual: cliente.aulaAtual,
    documentoAtual: cliente.documentoAtual,
    lerLegenda: createRouterClient(midia, { context: contexto }).lerLegenda,
  };
};
