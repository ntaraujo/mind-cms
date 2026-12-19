import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "../../lib/cn";

/** Escuro para agir: principal em pílula `dark`, secundário em pílula branca. */
export const estiloBotao = cva(
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-pilula font-bold whitespace-nowrap transition-[background-color,color,transform] duration-200 ease-mind select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variante: {
        principal: "bg-dark text-light hover:bg-cinza-300",
        secundario:
          "border border-cinza-100 bg-light text-dark hover:border-cinza-200",
        claro: "bg-light text-dark hover:bg-cinza-50",
        fantasma: "text-dark hover:bg-cinza-100",
      },
      tamanho: {
        padrao: "h-12 px-6 text-[0.9375rem]",
        compacto: "h-11 px-5 text-sm",
        icone: "size-11",
      },
    },
    defaultVariants: { variante: "principal", tamanho: "padrao" },
  },
);

export function Botao({
  className,
  variante,
  tamanho,
  asChild = false,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof estiloBotao> & { asChild?: boolean }) {
  const Componente = asChild ? Slot.Root : "button";
  return (
    <Componente
      className={cn(estiloBotao({ variante, tamanho }), className)}
      {...props}
    />
  );
}
