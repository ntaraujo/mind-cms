import { participantesDemonstracaoSchema } from "@mind/contrato";

import type { ArquivosConteudo } from "./catalogo";

export const carregarParticipantesDemonstracaoMock = (
  arquivos: ArquivosConteudo,
) => {
  const arquivo = arquivos.get("demonstracao/participantes.json");
  if (arquivo === undefined)
    throw new Error("Arquivo de participantes de demonstração ausente");
  return participantesDemonstracaoSchema.parse(JSON.parse(arquivo));
};
