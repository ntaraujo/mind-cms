import { readFile } from "node:fs/promises";
import { criarMockHttp } from "@mind/mock";
import { carregarAcervoDemonstracao } from "./acervo";
import { montarAgendaMetricas, selecionarTurmaDemonstracao } from "./agenda";
import { montarAulasAoVivo } from "./aulas-ao-vivo";
import {
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
} from "./plano-progresso";

const raizConteudo = new URL("../conteudo/", import.meta.url);
const arquivos = await carregarAcervoDemonstracao();
const caminhosJson = [
  ...new Bun.Glob("**/*.json").scanSync(Bun.fileURLToPath(raizConteudo)),
];
for (const caminho of caminhosJson) {
  const relativo = caminho.replaceAll("\\", "/");
  arquivos.set(
    relativo,
    await Bun.file(new URL(relativo, raizConteudo)).text(),
  );
}

const demonstracao = {
  montarAgendaMetricas,
  selecionarTurmaDemonstracao,
  montarAulasAoVivo,
  montarMarcosPublicacaoDemonstracao,
  projetarFatosProgressoDemonstracao,
  projetarFatosProgressoIndividual,
};
const origem = "http://127.0.0.1:8788";
const raizMidia = new URL("../../ui/public/midia/", import.meta.url);
const mock = await criarMockHttp(
  arquivos,
  demonstracao,
  origem,
  async (caminho, signal) => {
    const nome = /^\/midia\/([a-z0-9-]+\.(?:vtt|mp4))$/.exec(caminho)?.[1];
    if (nome === undefined)
      throw new Error(`Caminho de acervo inválido: ${caminho}`);
    try {
      const bytes = await readFile(new URL(nome, raizMidia), { signal });
      return new Response(bytes, {
        headers: {
          "content-type": nome.endsWith(".vtt") ? "text/vtt" : "video/mp4",
        },
      });
    } catch (causa) {
      if (causa instanceof Error && "code" in causa && causa.code === "ENOENT")
        return new Response(null, { status: 404 });
      throw causa;
    }
  },
);

Bun.serve({
  hostname: "127.0.0.1",
  port: 8788,
  fetch: mock.fetch,
});
