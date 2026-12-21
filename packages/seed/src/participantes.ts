import { participantesDemonstracaoSchema } from "@mind/contrato";

export const carregarParticipantesDemonstracao = async () =>
  participantesDemonstracaoSchema.parse(
    JSON.parse(
      await Bun.file(
        new URL("../conteudo/demonstracao/participantes.json", import.meta.url),
      ).text(),
    ),
  );
