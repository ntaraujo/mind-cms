import type { ReactNode } from "react";
import { Info } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/componentes/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Topo de toda tela do painel: um voltar pequeno opcional numa linha, o título
 * como destaque e as ações na mesma linha, à direita. A descrição é curta;
 * o que explica um número mora no ícone de informação ao lado dele.
 */
export function CabecalhoPainel({
  titulo,
  descricao,
  acima,
  acoes,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  acima?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {acima}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-titulo-2 text-balance md:text-titulo-1">
            {titulo}
          </h1>
          {descricao === undefined ? null : (
            <p className="text-muted-foreground">{descricao}</p>
          )}
        </div>
        {acoes === undefined ? null : (
          <div className="flex shrink-0 items-center gap-1 pt-1 sm:gap-2">
            {acoes}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * Como um número é contado, atrás de um ícone de informação: quem quer saber
 * abre, e a tela fica só com o número.
 */
export function Definicao({
  sobre,
  children,
  className,
}: {
  sobre: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Como contamos: ${sobre}`}
        title="Como contamos"
        className={cn(
          "inline-grid size-8 shrink-0 place-items-center rounded-redondo text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-muted data-[state=open]:text-foreground",
          className,
        )}
      >
        <Info aria-hidden className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 text-sm leading-relaxed">
        {children}
      </PopoverContent>
    </Popover>
  );
}
