import { duracoesVideosDemonstracaoSchema } from "@mind/contrato";

import type { ArquivosConteudo } from "./catalogo";
import { exigir } from "./markdown";

export const lerDuracoesVideosDemonstracao = (arquivos: ArquivosConteudo) => {
  const caminho = "demonstracao/duracoes-videos.json";
  const texto = exigir(
    "conteúdo",
    `o arquivo ${caminho}`,
    arquivos.get(caminho),
  );
  return duracoesVideosDemonstracaoSchema.parse(JSON.parse(texto));
};
