/**
 * A situação de um item do editor: nunca publicado, publicado igual ao
 * rascunho, ou publicado com mudanças que o aluno ainda não vê. O rascunho e
 * o publicado vêm do mesmo produtor, então a comparação do conteúdo basta.
 */
export type SituacaoConteudo = "rascunho" | "publicado" | "alterado";

export const situacaoConteudo = <T>(
  rascunho: T,
  publicado: T | null,
): SituacaoConteudo => {
  if (publicado === null) return "rascunho";
  return JSON.stringify(rascunho) === JSON.stringify(publicado)
    ? "publicado"
    : "alterado";
};

export const rotuloSituacao: Readonly<Record<SituacaoConteudo, string>> = {
  rascunho: "Rascunho",
  publicado: "Publicado",
  alterado: "Publicado, com mudanças não publicadas",
};
