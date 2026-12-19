import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

/** Moldura das páginas fora da área do aluno: redefinir senha, selo público. */
export function PaginaAvulsa({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-10 px-5 py-8 md:py-12">
      <Link
        to="/"
        className="flex min-h-11 items-center gap-3 text-lg font-black tracking-[-0.03em]"
      >
        <span
          aria-hidden
          className="grid size-9 place-items-center rounded-quadro bg-dark"
        >
          <span className="size-3 rounded-redondo bg-coral" />
        </span>
        Trilhas
      </Link>
      <div className="flex w-full max-w-md flex-col gap-6">{children}</div>
    </main>
  );
}
