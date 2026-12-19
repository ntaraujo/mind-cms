import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

const toggleVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 border border-border bg-card font-bold transition-colors outline-none hover:border-cinza-200 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        pilula: "h-11 rounded-pilula px-5 text-sm",
        quadro: "h-14 flex-col rounded-quadro",
      },
    },
    defaultVariants: { variant: "pilula" },
  },
);

function ToggleGroup({
  className,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn("flex gap-2", className)}
      {...props}
    />
  );
}

function ToggleGroupItem({
  className,
  variant,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleVariants>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(toggleVariants({ variant }), className)}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
