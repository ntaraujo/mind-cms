import type { ArquivosConteudo } from "@mind/mock";

/**
 * Os arquivos do conteúdo da #5 que o mock no navegador lê. Este módulo só
 * é carregado no modo mock, por import dinâmico.
 */
const brutos = import.meta.glob<string>(
  [
    "../../../seed/conteudo/aulas/*.md",
    "../../../seed/conteudo/cursos/*.md",
    "../../../seed/conteudo/jornadas.md",
    "../../../seed/conteudo/documentos/*.md",
    "../../../seed/conteudo/demonstracao/regras-recomendacao.json",
  ],
  { query: "?raw", import: "default", eager: true },
);

export const arquivosConteudo: ArquivosConteudo = new Map(
  Object.entries(brutos).map(([caminho, texto]): [string, string] => [
    caminho.replace(/^.*\/seed\/conteudo\//, ""),
    texto,
  ]),
);
