import type { ComponentProps } from "react";
import { Label } from "radix-ui";

import { cn } from "../../lib/cn";

export function Rotulo({
  className,
  ...props
}: ComponentProps<typeof Label.Root>) {
  return (
    <Label.Root
      className={cn("text-sm font-bold text-dark", className)}
      {...props}
    />
  );
}

export function Entrada({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-12 w-full rounded-pilula border border-cinza-100 bg-light px-5 text-base text-dark transition-colors duration-200 placeholder:text-cinza-300 hover:border-cinza-200 focus-visible:border-dark aria-invalid:border-coral-escuro",
        className,
      )}
      {...props}
    />
  );
}
