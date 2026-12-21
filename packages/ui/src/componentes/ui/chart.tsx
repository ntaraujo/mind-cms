import {
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import * as RechartsPrimitive from "recharts";

import { cn } from "@/lib/utils";

/**
 * Gráficos no padrão do shadcn/ui, sobre o Recharts. Cada série tem um rótulo
 * e uma cor; a cor vira a variável `--color-<chave>` dentro do gráfico, então
 * as barras e linhas usam `var(--color-<chave>)` e seguem o tema.
 */
export type ChartConfig = Readonly<
  Record<string, { readonly label: string; readonly color: string }>
>;

export function ChartContainer({
  config,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  config: ChartConfig;
  children: ReactElement;
}) {
  const id = `grafico-${useId().replace(/:/g, "")}`;
  const variaveis = Object.entries(config)
    .map(([chave, item]) => `--color-${chave}: ${item.color};`)
    .join(" ");
  return (
    <div
      data-slot="chart"
      data-chart={id}
      className={cn(
        "flex aspect-video justify-center text-xs",
        "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-layer]:outline-hidden [&_.recharts-surface]:outline-hidden",
        className,
      )}
      {...props}
    >
      <style>{`[data-chart=${id}] { ${variaveis} }`}</style>
      <RechartsPrimitive.ResponsiveContainer>
        {children}
      </RechartsPrimitive.ResponsiveContainer>
    </div>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;

/** A caixa da dica: um título curto e as linhas de valor. */
export function ChartTooltipContent({
  titulo,
  children,
}: {
  titulo: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-36 gap-1 rounded-quadro bg-card px-3 py-2 text-xs text-card-foreground shadow-flutuante">
      <p className="font-bold">{titulo}</p>
      <div className="text-muted-foreground">{children}</div>
    </div>
  );
}
