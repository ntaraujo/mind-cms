import { contrato } from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { EstadoProgresso } from "./estado";

export const criarRotaProgressoDoAluno = (
  autenticada: Definidores["autenticada"],
  estado: Pick<EstadoProgresso, "progressoDoAluno">,
) =>
  autenticada(contrato.progresso.doAluno).handler(
    ({ context, input, errors }) => {
      if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
      const resumo = estado.progressoDoAluno(
        context.empresaId,
        input.usuarioId,
      );
      if (resumo === null) throw errors.NAO_ENCONTRADO();
      return resumo;
    },
  );
