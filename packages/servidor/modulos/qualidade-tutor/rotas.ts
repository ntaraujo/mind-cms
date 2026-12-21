import { contrato, type LeituraRelatorioTutor } from "@mind/contrato";
import type { criarDefinidores } from "../../src/rotas/contexto";

export const criarRotasQualidadeTutor = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  lerRelatorio: () => LeituraRelatorioTutor,
) => ({
  ultimoRelatorio: autenticada(contrato.qualidadeTutor.ultimoRelatorio).handler(
    ({ context, errors }) => {
      if (!context.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
      return lerRelatorio();
    },
  ),
});
