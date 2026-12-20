import type { Papel } from "@mind/contrato";

/**
 * Para onde cada conta vai, em ordem de precedência: quem é aluno usa o app
 * do aluno; quem é só da plataforma, o painel da plataforma; quem é só admin da
 * empresa ainda não tem tela neste app e vê o aviso de acesso. Cada guarda
 * de rota manda para cá, e cada destino aceita a conta que recebe, então
 * não há ida e volta entre telas.
 */
export type DestinoDaConta = "/inicio" | "/plataforma" | "/sem-acesso";

export const destinoDaConta = (papeis: readonly Papel[]): DestinoDaConta => {
  if (papeis.includes("aluno")) return "/inicio";
  if (papeis.includes("plataforma")) return "/plataforma";
  return "/sem-acesso";
};
