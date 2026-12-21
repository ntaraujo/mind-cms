import type { CamadaConfiguracao } from "./configuracao";
import type { ExplicarItemEntrada, ExplicarItemSaida } from "./privacidade";

const mensagensPorCamada = {
  padrao: "Este item faz parte da configuração padrão.",
  global: "Este item vem de uma configuração da plataforma.",
  empresa: "Este item vem de uma configuração da sua empresa.",
  turma: "Este item vem de uma configuração da sua turma.",
  trilha: "Este item vem de uma configuração da sua trilha.",
  aluno: "Este item vem de uma configuração para o seu perfil.",
} satisfies Record<CamadaConfiguracao, string>;

export const descreverOrigemVisivel = ({
  itemId,
  camada,
  textoVisivel,
}: ExplicarItemEntrada): ExplicarItemSaida => ({
  itemId,
  explicacao:
    textoVisivel === null
      ? mensagensPorCamada[camada]
      : `${mensagensPorCamada[camada]} ${textoVisivel}`,
});
