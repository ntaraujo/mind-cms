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
    /** Texto sobre preenchimento da cor: roxo aceita branco, os outros pedem `dark`. */
    readonly textoSobrePreenchimento: string;
  }
> = {
  flow: {
    preenchimento: "bg-coral",
    tom8: "bg-coral-8",
    tom16: "bg-coral-16",
    textoSobrePreenchimento: "text-dark",
  },
  focus: {
    preenchimento: "bg-roxo",
    tom8: "bg-roxo-8",
    tom16: "bg-roxo-16",
    textoSobrePreenchimento: "text-light",
  },
  mastery: {
    preenchimento: "bg-verde",
    tom8: "bg-verde-8",
    tom16: "bg-verde-16",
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
      className={className}
      indicatorClassName={corDoPilar[pilar].preenchimento}
    />
  );
}
