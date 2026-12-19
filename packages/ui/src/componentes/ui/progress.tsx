import type { ComponentProps } from "react";
import { Progress as ProgressPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

/** shadcn/ui Progress. A cor do indicador vem de quem usa: a cor da jornada. */
function Progress({
  className,
  indicatorClassName,
  value,
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root> & {
  indicatorClassName?: string;
}) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-pilula bg-muted",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "h-full w-full flex-1 rounded-pilula bg-primary transition-transform duration-[420ms] ease-mind",
          indicatorClassName,
        )}
        style={{
          transform: `translateX(-${100 - (value === null || value === undefined ? 0 : value)}%)`,
        }}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
