import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * A raiz é a entrada do produto: a tela de entrar manda quem já tem sessão
 * para o destino da conta e mostra o formulário a quem não tem. Ir direto a
 * uma área deixaria o login voltar para ela, mesmo não sendo a da conta.
 */
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/entrar" });
  },
});
