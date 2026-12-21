import type { ReactNode } from "react";

import { Label } from "@/componentes/ui/label";
import { cn } from "@/lib/utils";

/**
 * Um campo de formulário: rótulo, controle e uma dica curta embaixo. A dica
 * fica ligada ao controle pelo id `${id}-dica`, que o controle cita em
 * `aria-describedby`.
 */
export function Campo({
  id,
  rotulo,
  dica,
  className,
  children,
}: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {dica === undefined ? null : (
        <p id={`${id}-dica`} className="text-sm text-muted-foreground">
          {dica}
        </p>
      )}
    </div>
  );
}

/** Lista de objetivos digitada uma por linha, sem linhas vazias. */
export const linhas = (texto: string) =>
  texto
    .split("\n")
    .map((linha) => linha.trim())
    .filter((linha) => linha.length > 0);
