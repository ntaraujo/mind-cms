import { useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { TelaErro } from "@/componentes/estados";
import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { destinoDaConta } from "@/lib/papeis";

/**
 * A conta entrou, mas não tem papel de aluno, de admin nem da plataforma. A
 * tela diz isso e oferece sair, em vez de mandar a conta de uma tela para
 * outra.
 */
export const Route = createFileRoute("/sem-acesso")({
  beforeLoad: async ({ context }) => {
    const sessao = await chamar(context.cliente.identidade.sessaoAtual());
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar" });
    }
    if (!sessao.ok) return { falhaSessao: sessao.erro } as const;
    const destino = destinoDaConta(sessao.valor.papeis);
    if (destino !== "/sem-acesso") throw redirect({ to: destino });
    return { falhaSessao: null } as const;
  },
  head: () => ({ meta: [{ title: "Acesso · Trilhas" }] }),
  component: TelaSemAcesso,
});

function TelaSemAcesso() {
  const { falhaSessao } = Route.useRouteContext();
  if (falhaSessao !== null) return <TelaErro error={falhaSessao} />;
  return <AvisoSemAcesso />;
}

function AvisoSemAcesso() {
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
      <h1 className="text-titulo-2">Esta conta ainda não tem acesso.</h1>
      <p className="leitura text-muted-foreground">
        Ela não está ligada às trilhas, ao painel da empresa nem à equipe da
        plataforma. Peça acesso a quem administra a conta da sua empresa, ou
        entre com outra conta.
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
