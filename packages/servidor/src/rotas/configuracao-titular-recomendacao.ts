import type {
  ContextoAutenticado,
  ContextoConfiguracao,
  LerAtribuicoesRecomendacao,
} from "@mind/contrato";

export const criarFonteConfiguracaoTitularRecomendacao = (
  contextoTitular: ContextoAutenticado,
  lerAtribuicoes: LerAtribuicoesRecomendacao,
) => ({
  titular: (recorte: ContextoConfiguracao["recorte"]) =>
    lerAtribuicoes(contextoTitular, recorte),
});
