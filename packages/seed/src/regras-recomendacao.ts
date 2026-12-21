export const lerRegrasRecomendacao = () =>
  Bun.file(
    new URL(
      "../conteudo/demonstracao/regras-recomendacao.json",
      import.meta.url,
    ),
  ).text();
