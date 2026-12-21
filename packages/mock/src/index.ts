export type { ArquivosConteudo } from "./dados/catalogo";
export { listarVideosDoAcervo } from "./dados/catalogo";
export { lerDuracoesVideosDemonstracao } from "./dados/duracoes-videos";
export { roteiroDe } from "./dados/roteiro";
export {
  criarClienteMockNoNavegador,
  criarTransporteMockNoNavegador,
} from "./navegador";
export {
  criarMock,
  criarMockComUpload,
  criarMockHttp,
  type CookieSessao,
  type DemonstracaoMock,
  type RoteadorMock,
} from "./roteador";
export { criarMockConteudo } from "./conteudo";
export { criarAcervoMock, type AcervoMock } from "./conteudo-dados";
export { lerAcervoInicial } from "./acervo-inicial";
export { carregarParticipantesDemonstracaoMock } from "./dados/participantes-demonstracao";
export {
  montarPerfisIniciaisDemonstracao,
  perfilMarina,
} from "./dados/perfis-iniciais-demonstracao";
