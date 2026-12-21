"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";

import { toggleVariants } from "@/componentes/ui/toggle";

/** Variável CSS do espaço entre itens, tipada sem conversão forçada. */
const estiloDoEspaco = (
  spacing: number,
): React.CSSProperties & { "--gap": number } => ({
  "--gap": spacing,
});

type VariantesToggle = VariantProps<typeof toggleVariants>;

/**
 * O grupo define a aparência de todos os itens: variante, tamanho e espaço
 * entre eles são obrigatórios aqui e o item só lê o que o grupo passou.
 */
interface EstiloDoGrupo {
  readonly variant: NonNullable<VariantesToggle["variant"]>;
  readonly size: NonNullable<VariantesToggle["size"]>;
  readonly spacing: number;
}

/** Um item do grupo: o valor que ele escolhe, o que mostra e se está ativo. */
export interface ItemDoGrupo {
  readonly valor: string;
  readonly conteudo: React.ReactNode;
  readonly desabilitado: boolean;
}

/**
 * O grupo desenha os próprios itens a partir de `itens`: o item só existe
 * dentro do grupo e recebe dele o estilo, sem contexto que possa faltar.
 */
function ToggleGroup({
  className,
  variant,
  size,
  spacing,
  itens,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  EstiloDoGrupo & { readonly itens: readonly ItemDoGrupo[] }) {
  const estilo = { variant, size, spacing };
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={estiloDoEspaco(spacing)}
      className={cn(
        "group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-pilula",
        className,
      )}
      {...props}
    >
      {itens.map((item) => (
        <ToggleGroupItem
          key={item.valor}
          estilo={estilo}
          value={item.valor}
          disabled={item.desabilitado}
        >
          {item.conteudo}
        </ToggleGroupItem>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  estilo,
  className,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & {
  readonly estilo: EstiloDoGrupo;
}) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={estilo.variant}
      data-size={estilo.size}
      data-spacing={estilo.spacing}
      className={cn(
        toggleVariants({ variant: estilo.variant, size: estilo.size }),
        "min-w-0 shrink-0 focus:z-10 focus-visible:z-10",
        "data-[spacing=0]:rounded-none data-[spacing=0]:first:rounded-l-pilula data-[spacing=0]:last:rounded-r-pilula data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l",
        className,
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  );
}

export { ToggleGroup };
