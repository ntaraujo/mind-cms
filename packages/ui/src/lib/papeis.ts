import type { Papel } from "@mind/contrato";

/**
 * Para onde cada conta vai ao entrar, em ordem de precedência: admin da
 * empresa vai ao painel; equipe da plataforma, ao painel da plataforma; aluno, ao app
 * do aluno; uma conta sem nenhum desses papéis vê o aviso de acesso. Cada
 * guarda de área manda para cá quem não é dela, e cada destino aceita a
 * conta que recebe, então não há ida e volta entre telas.
 */
export type DestinoDaConta =
  "/admin" | "/plataforma" | "/inicio" | "/sem-acesso";

export const destinoDaConta = (papeis: readonly Papel[]): DestinoDaConta => {
  if (papeis.includes("admin")) return "/admin";
  if (papeis.includes("plataforma")) return "/plataforma";
  if (papeis.includes("aluno")) return "/inicio";
  return "/sem-acesso";
};
