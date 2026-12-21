import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";
import type { EstadoProgresso } from "./estado";
import type { SaidaEventos } from "./saida";

export const criarRotaProgressoDoAluno = (
  autenticada: Definidores["autenticada"],
  estado: Pick<EstadoProgresso, "progressoDoAluno">,
  saida: Pick<SaidaEventos, "registrar">,
) =>
  autenticada(contrato.progresso.doAluno).handler(
    ({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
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
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          // A empresa ausente do mock de Empresas sobe tipada, com a causa.
          const resumo = yield* estado.progressoDoAluno(
            context.empresaId,
            input.usuarioId,
          );
          if (resumo === null) {
            registrar("acesso_negado");
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          }
          registrar("leitura_sensivel");
          return resumo;
        }),
      ),
  );
