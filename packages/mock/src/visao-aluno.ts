import {
  recomendacaoContrato,
  type ContextoAutenticado,
  type InicioAdministrativo,
  type OrdemCatalogo,
  type UsuarioId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";
import type { PessoaMock } from "./identidade-navegador";
import type { SaidaEventos } from "./saida";

interface DependenciasVisaoAluno<FalhaAluno, FalhaInicio, FalhaOrdem> {
  /** O aluno com vínculo ativo de aluno na empresa, lido da identidade viva. */
  readonly aluno: (
    empresaId: ContextoAutenticado["empresaId"],
    usuarioId: UsuarioId,
  ) => Effect.Effect<PessoaMock | undefined, FalhaAluno>;
  readonly inicio: (
    aluno: PessoaMock,
    agora: Date,
  ) => Effect.Effect<InicioAdministrativo, FalhaInicio>;
  readonly ordemCatalogo: (
    aluno: PessoaMock,
    agora: Date,
  ) => Effect.Effect<OrdemCatalogo, FalhaOrdem>;
  readonly saida: SaidaEventos;
}

export const criarRotasVisaoAluno = <FalhaAluno, FalhaInicio, FalhaOrdem>(
  autenticada: Definidores["autenticada"],
  dependencias: DependenciasVisaoAluno<FalhaAluno, FalhaInicio, FalhaOrdem>,
) => {
  const consultar = <T, Negado, Ausente, FalhaProjecao>(
    contexto: ContextoAutenticado,
    usuarioId: UsuarioId,
    recurso: "recomendacao.inicioDoAluno" | "recomendacao.ordemCatalogoDoAluno",
    recusas: {
      readonly SEM_PERMISSAO: () => Negado;
      readonly NAO_ENCONTRADO: () => Ausente;
    },
    projetar: (
      aluno: PessoaMock,
      agora: Date,
    ) => Effect.Effect<T, FalhaProjecao>,
  ) =>
    Effect.gen(function* () {
      const podeVisualizar =
        contexto.papeis.includes("admin") ||
        contexto.papeis.includes("plataforma");
      const aluno = podeVisualizar
        ? yield* dependencias.aluno(contexto.empresaId, usuarioId)
        : undefined;
      const agora = new Date();
      dependencias.saida.registrar(contexto.empresaId, agora, {
        tipo: "auditoria.registro_solicitado",
        payload: {
          usuarioId: contexto.usuarioId,
          acao: aluno === undefined ? "acesso_negado" : "leitura_sensivel",
          recurso,
        },
      });
      // Uma única recusa não distingue aluno de outra empresa de um ID inexistente.
      if (aluno === undefined) {
        if (!podeVisualizar) return yield* Effect.fail(recusas.SEM_PERMISSAO());
        return yield* Effect.fail(recusas.NAO_ENCONTRADO());
      }
      return yield* projetar(aluno, agora);
    });

  return {
    inicioDoAluno: autenticada(recomendacaoContrato.inicioDoAluno).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          consultar(
            context,
            input.usuarioId,
            "recomendacao.inicioDoAluno",
            errors,
            dependencias.inicio,
          ),
        ),
    ),
    ordemCatalogoDoAluno: autenticada(
      recomendacaoContrato.ordemCatalogoDoAluno,
    ).handler(({ context, input, errors }) =>
      Effect.runPromise(
        consultar(
          context,
          input.usuarioId,
          "recomendacao.ordemCatalogoDoAluno",
          errors,
          dependencias.ordemCatalogo,
        ),
      ),
    ),
  };
};
