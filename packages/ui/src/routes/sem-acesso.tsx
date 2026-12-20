import { useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { destinoDaConta } from "@/lib/papeis";

/**
 * A conta entrou, mas não é de aluno nem da equipe da plataforma: hoje é a
 * conta só de admin da empresa, cujo painel não faz parte deste app. A tela
 * diz isso e oferece sair, em vez de mandar a conta de uma tela para outra.
 */
export const Route = createFileRoute("/sem-acesso")({
  beforeLoad: async ({ context }) => {
    const sessao = await chamar(context.cliente.identidade.sessaoAtual());
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar" });
    }
    if (!sessao.ok) throw new Error(sessao.mensagem);
    const destino = destinoDaConta(sessao.valor.papeis);
    if (destino !== "/sem-acesso") throw redirect({ to: destino });
  },
  head: () => ({ meta: [{ title: "Acesso · Trilhas" }] }),
  component: TelaSemAcesso,
});

function TelaSemAcesso() {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);

  const sair = async () => {
    const resultado = await chamar(cliente.identidade.sair());
    if (!resultado.ok) {
      setErro(`Não conseguimos sair: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({ to: "/entrar" });
  };

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-5 py-12 md:py-20">
      <p className="rotulo">Sua conta</p>
      <h1 className="text-titulo-2">Esta conta não abre o app do aluno.</h1>
      <p className="leitura text-muted-foreground">
        Ela é de administração da empresa, e o painel administrativo não fica
        neste app. Para fazer as trilhas, entre com uma conta de aluno.
      </p>
      {erro === null ? null : (
        <p
          role="alert"
          className="rounded-quadro bg-amarelo px-4 py-3 font-bold"
        >
          {erro}
        </p>
      )}
      <Button className="w-fit" onClick={() => void sair()}>
        <LogOut aria-hidden />
        Sair
      </Button>
    </main>
  );
}
