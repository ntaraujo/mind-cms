import type { Pilar } from "@mind/contrato";

import { Badge } from "@/componentes/ui/badge";
import { Progress } from "@/componentes/ui/progress";
import { cn } from "@/lib/utils";

/**
 * A jornada é a cor: Flow coral, Focus roxo, Mastery verde. As classes ficam
 * escritas por inteiro para o Tailwind encontrá-las.
 */
export const corDoPilar: Record<
  Pilar,
  {
    readonly preenchimento: string;
    readonly tom8: string;
    readonly tom16: string;
    /** Pinta o indicador da barra de progresso do shadcn com a cor da jornada. */
    readonly indicador: string;
    /** Texto sobre preenchimento da cor: roxo aceita branco, os outros pedem `dark`. */
    readonly textoSobrePreenchimento: string;
  }
> = {
  flow: {
    preenchimento: "bg-coral",
    tom8: "bg-coral-8",
    tom16: "bg-coral-16",
    indicador: "*:data-[slot=progress-indicator]:bg-coral",
    textoSobrePreenchimento: "text-dark",
  },
  focus: {
    preenchimento: "bg-roxo",
    tom8: "bg-roxo-8",
    tom16: "bg-roxo-16",
    indicador: "*:data-[slot=progress-indicator]:bg-roxo",
    textoSobrePreenchimento: "text-light",
  },
  mastery: {
    preenchimento: "bg-verde",
    tom8: "bg-verde-8",
    tom16: "bg-verde-16",
    indicador: "*:data-[slot=progress-indicator]:bg-verde",
    textoSobrePreenchimento: "text-dark",
  },
};

export function EtiquetaJornada({
  pilar,
  nome,
  tema,
  className,
}: {
  pilar: Pilar;
  nome: string;
  tema: string;
  className?: string;
}) {
  return (
    <Badge
      className={cn("text-foreground", corDoPilar[pilar].tom16, className)}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-redondo",
          corDoPilar[pilar].preenchimento,
        )}
      />
      {nome} · {tema}
    </Badge>
  );
}

/**
 * Barra de progresso na cor da jornada. O contorno e a ponta do preenchimento
 * em `dark` dão o contraste de 3:1 que coral e verde não têm sobre claro:
 * dá para ler o tamanho da barra e até onde ela foi sem depender da cor.
 */
export function BarraProgresso({
  fracao,
  pilar,
  rotulo,
  className,
}: {
  fracao: number;
  pilar: Pilar;
  rotulo: string;
  className?: string;
}) {
  return (
    <Progress
      value={Math.round(Math.min(1, Math.max(0, fracao)) * 100)}
      aria-label={rotulo}
      className={cn(
        "bg-cinza-100 outline-1 outline-dark outline-solid *:data-[slot=progress-indicator]:border-r-2 *:data-[slot=progress-indicator]:border-dark",
        corDoPilar[pilar].indicador,
        className,
      )}
    />
  );
}
