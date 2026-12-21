import type { ReactNode } from "react";

/**
 * Moldura das telas sem menu. A marca aqui não é link: a única saída é a
 * ação do topo, que diz para onde vai.
 */
export function TelaCheia({
  saida,
  children,
}: {
  saida: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-[72px] w-full max-w-3xl items-center justify-between gap-4 px-5 md:px-10">
        <span className="flex items-center gap-3 text-lg font-black tracking-[-0.03em]">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-quadro bg-primary"
          >
            <span className="size-3 rounded-redondo bg-coral" />
          </span>
          Trilhas
        </span>
        {saida}
      </header>
      <main
        id="conteudo"
        className="mx-auto w-full max-w-3xl px-5 pt-4 pb-16 md:px-10 md:pt-8"
      >
        {children}
      </main>
    </div>
  );
}
