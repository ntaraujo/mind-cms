import { contrato } from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { EstadoProgresso } from "./estado";
import type { SaidaEventos } from "./saida";

export const criarRotaProgressoDoAluno = (
  autenticada: Definidores["autenticada"],
  estado: Pick<EstadoProgresso, "progressoDoAluno">,
  saida: Pick<SaidaEventos, "registrar">,
) =>
  autenticada(contrato.progresso.doAluno).handler(
    ({ context, input, errors }) => {
      const registrar = (acao: "acesso_negado" | "leitura_sensivel") =>
        saida.registrar(context.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: context.usuarioId,
            acao,
            recurso: "progresso.doAluno",
          },
        });
      if (!context.papeis.includes("admin")) {
        registrar("acesso_negado");
        throw errors.SEM_PERMISSAO();
      }
      const resumo = estado.progressoDoAluno(
        context.empresaId,
        input.usuarioId,
      );
      if (resumo === null) {
        registrar("acesso_negado");
        throw errors.NAO_ENCONTRADO();
      }
      registrar("leitura_sensivel");
      return resumo;
    },
  );
