import { redirect } from "@tanstack/react-router";

import type { ClienteContrato } from "@mind/contrato";

import { chamar } from "../contrato/erros";
import { destinoDaConta } from "./papeis";

/**
 * A guarda das telas do aluno, com ou sem o menu: sem sessão, volta para o
 * login; sem o papel de aluno, vai ao destino da conta, que nunca é uma
 * tela do aluno. Qualquer outra falha chega como valor em `acesso`, para o
 * layout mostrá-la no lugar do conteúdo.
 */
export const exigirAluno = async (
  cliente: ClienteContrato,
  voltarPara: string,
) => {
  const resultado = await chamar(cliente.identidade.sessaoAtual());
  if (!resultado.ok && resultado.codigo === "NAO_AUTENTICADO") {
    throw redirect({ to: "/entrar", search: { voltarPara } });
  }
  if (!resultado.ok) {
    return { acesso: { ok: false, erro: resultado.erro } } as const;
  }
  if (!resultado.valor.papeis.includes("aluno")) {
    throw redirect({ to: destinoDaConta(resultado.valor.papeis) });
  }
  const perfil = await chamar(cliente.identidade.perfil());
  if (!perfil.ok) return { acesso: { ok: false, erro: perfil.erro } } as const;
  return {
    acesso: { ok: true, sessao: resultado.valor, perfil: perfil.valor },
  } as const;
};
