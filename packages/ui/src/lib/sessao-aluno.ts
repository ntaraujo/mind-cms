import { redirect } from "@tanstack/react-router";

import type { ClienteContrato } from "@mind/contrato";

import { chamar } from "../contrato/erros";
import { destinoDaConta } from "./papeis";

/**
 * A guarda das telas do aluno, com ou sem o menu: sem sessão, volta para o
 * login; sem o papel de aluno, vai ao destino da conta, que nunca é uma
 * tela do aluno.
 */
export const exigirAluno = async (
  cliente: ClienteContrato,
  voltarPara: string,
) => {
  const resultado = await chamar(cliente.identidade.sessaoAtual());
  if (!resultado.ok && resultado.codigo === "NAO_AUTENTICADO") {
    throw redirect({ to: "/entrar", search: { voltarPara } });
  }
  if (!resultado.ok) throw new Error(resultado.mensagem);
  if (!resultado.valor.papeis.includes("aluno")) {
    throw redirect({ to: destinoDaConta(resultado.valor.papeis) });
  }
  const perfil = await cliente.identidade.perfil();
  return { sessao: resultado.valor, perfil };
};
