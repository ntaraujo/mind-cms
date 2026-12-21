import type { ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { CircleAlert, RotateCw } from "lucide-react";

import { Button } from "@/componentes/ui/button";
import type { Falha } from "@/lib/chamada";
import { cn } from "@/lib/utils";

/**
 * Quando a leitura de uma tela falha: diz o que não carregou e a causa
 * original, e deixa tentar de novo pelo fluxo normal (recarregar a rota).
 */
export function FalhaDaTela({
  titulo,
  falha,
}: {
  titulo: string;
  falha: Falha;
}) {
  const router = useRouter();
  if (falha.codigo === "SEM_PERMISSAO") {
    return (
      <section className="flex max-w-xl flex-col gap-4 py-12">
        <p className="rotulo">Sem permissão</p>
        <h1 className="text-titulo-2">Esta tela é da equipe da plataforma.</h1>
        <p className="leitura text-muted-foreground">
          Sua conta não tem acesso a {titulo.toLowerCase()}.
        </p>
      </section>
    );
  }
  if (falha.codigo === "NAO_ENCONTRADO") {
    return (
      <section className="flex max-w-xl flex-col gap-4 py-12">
        <p className="rotulo">Não encontrado</p>
        <h1 className="text-titulo-2">Este item não existe mais.</h1>
        <p className="leitura text-muted-foreground">
          Ele pode ter sido excluído por outra pessoa da equipe.
        </p>
        <div>
          <Button asChild>
            <Link to="/plataforma">Voltar aos cursos</Link>
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section className="flex max-w-xl flex-col gap-4 py-12">
      <p className="rotulo">Algo falhou</p>
      <h1 className="text-titulo-2">Não conseguimos carregar {titulo}.</h1>
      <p className="leitura text-muted-foreground">
        {falha.codigo === "SEM_RESPOSTA"
          ? "O servidor não respondeu a tempo."
          : "O motivo aparece abaixo."}
      </p>
      <pre className="overflow-x-auto rounded-quadro bg-card p-4 text-sm whitespace-pre-wrap text-muted-foreground">
        {falha.mensagem}
      </pre>
      <div>
        <Button onClick={() => void router.invalidate()}>
          <RotateCw aria-hidden />
          Tentar de novo
        </Button>
      </div>
    </section>
  );
}

/** Aviso de falha de uma ação, perto de onde ela aconteceu. */
export function AvisoFalha({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold",
        className,
      )}
    >
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Rótulo de seção pequeno, em caixa alta, acima de um grupo de campos. */
export function RotuloSecao({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-bold tracking-[.04em] text-muted-foreground uppercase">
      {children}
    </p>
  );
}
