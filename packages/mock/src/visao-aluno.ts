import {
  recomendacaoContrato,
  errosBase,
  type ContextoAutenticado,
  type InicioAdministrativo,
  type OrdemCatalogo,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";

import type { Definidores } from "./contexto";
import type { PessoaMock } from "./identidade-navegador";
import type { SaidaEventos } from "./saida";

interface DependenciasVisaoAluno {
  /** O aluno com vínculo ativo de aluno na empresa, lido da identidade viva. */
  readonly aluno: (
    empresaId: ContextoAutenticado["empresaId"],
    usuarioId: UsuarioId,
  ) => PessoaMock | undefined;
  readonly inicio: (
    aluno: PessoaMock,
    agora: Date,
  ) => Promise<InicioAdministrativo>;
  readonly ordemCatalogo: (
    aluno: PessoaMock,
    agora: Date,
  ) => Promise<OrdemCatalogo>;
  readonly saida: SaidaEventos;
}

export const criarRotasVisaoAluno = (
  autenticada: Definidores["autenticada"],
  dependencias: DependenciasVisaoAluno,
) => {
  const consultar = <T>(
    contexto: ContextoAutenticado,
    usuarioId: UsuarioId,
    recurso: "recomendacao.inicioDoAluno" | "recomendacao.ordemCatalogoDoAluno",
    projetar: (aluno: PessoaMock, agora: Date) => Promise<T>,
  ): Promise<T> => {
    const podeVisualizar =
      contexto.papeis.includes("admin") ||
      contexto.papeis.includes("plataforma");
    const aluno = podeVisualizar
      ? dependencias.aluno(contexto.empresaId, usuarioId)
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
      if (!podeVisualizar)
        throw new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO);
      throw new ORPCError("NAO_ENCONTRADO", errosBase.NAO_ENCONTRADO);
    }
    return projetar(aluno, agora);
  };

  return {
    inicioDoAluno: autenticada(recomendacaoContrato.inicioDoAluno).handler(
      ({ context, input }) =>
        consultar(
          context,
          input.usuarioId,
          "recomendacao.inicioDoAluno",
          dependencias.inicio,
        ),
    ),
    ordemCatalogoDoAluno: autenticada(
      recomendacaoContrato.ordemCatalogoDoAluno,
    ).handler(({ context, input }) =>
      consultar(
        context,
        input.usuarioId,
        "recomendacao.ordemCatalogoDoAluno",
        dependencias.ordemCatalogo,
      ),
    ),
  };
};
