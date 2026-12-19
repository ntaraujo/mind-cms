import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";

const badgeVariants = cva(
  "inline-flex h-7 w-fit shrink-0 items-center justify-center gap-2 overflow-hidden rounded-pilula border border-transparent px-3 text-[0.8125rem] font-bold whitespace-nowrap aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-cinza-300",
        secondary: "bg-secondary text-secondary-foreground [a&]:hover:bg-muted",
        destructive: "bg-destructive text-light",
        aviso: "bg-amarelo text-foreground",
        sucesso: "bg-check-16 text-foreground",
        outline: "border-border text-foreground [a&]:hover:bg-muted",
        ghost: "[a&]:hover:bg-muted",
        link: "text-primary underline-offset-4 [a&]:hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
