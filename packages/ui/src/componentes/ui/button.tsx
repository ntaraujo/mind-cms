import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

/**
 * shadcn/ui Button, ajustado ao design: pílula sempre; principal em `dark`,
 * secundário em pílula branca com borda fina (docs/design.md, princípio 4).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-pilula font-bold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-200 ease-mind outline-none select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-cinza-300",
        outline:
          "border border-border bg-card text-foreground hover:border-cinza-200",
        secondary: "bg-card text-foreground hover:bg-background",
        ghost: "text-foreground hover:bg-muted",
      },
      size: {
        default: "h-12 px-6 text-[0.9375rem]",
        sm: "h-11 px-5 text-sm",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
