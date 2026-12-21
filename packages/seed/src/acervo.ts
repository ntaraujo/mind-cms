export const carregarAcervoDemonstracao = async () => {
  const raiz = new URL("../conteudo/", import.meta.url);
  const caminhos = [
    ...new Bun.Glob("**/*.md").scanSync(Bun.fileURLToPath(raiz)),
  ]
    .map((caminho) => caminho.replaceAll("\\", "/"))
    .sort();

  return new Map(
    await Promise.all(
      caminhos.map(async (caminho) => {
        const texto = await Bun.file(new URL(caminho, raiz)).text();
        return [caminho, texto] as const;
      }),
    ),
  );
};
