import type { ArquivosConteudo, DemonstracaoMock } from "@mind/mock";
import {
  montarAgendaMetricas,
  selecionarTurmaDemonstracao,
} from "../../../seed/src/agenda";
import { montarAulasAoVivo } from "../../../seed/src/aulas-ao-vivo";
import {
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
} from "../../../seed/src/plano-progresso";

export const demonstracao = {
  montarAgendaMetricas,
  selecionarTurmaDemonstracao,
  montarAulasAoVivo,
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
} satisfies DemonstracaoMock;

/**
 * Os arquivos do conteúdo da #5 que o mock no navegador lê. Este módulo só
 * é carregado no modo mock, por import dinâmico.
 */
const brutos = import.meta.glob<string>(
  [
    "../../../seed/conteudo/aulas/*.md",
    "../../../seed/conteudo/cursos/*.md",
    "../../../seed/conteudo/jornadas.md",
    "../../../seed/conteudo/bem-estar/questionario.json",
    "../../../seed/conteudo/demonstracao/regras-recomendacao.json",
    "../../../seed/conteudo/demonstracao/participantes.json",
    "../../../seed/conteudo/demonstracao/historico-individual.json",
    "../../../seed/conteudo/documentos/*.md",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const arquivosConteudo: ArquivosConteudo = new Map(
  Object.entries(brutos).map(([caminho, texto]): [string, string] => [
    caminho.replace(/^.*\/seed\/conteudo\//, ""),
    texto,
  ]),
);
