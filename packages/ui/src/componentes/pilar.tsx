import type { Pilar } from "@mind/contrato";

import { cn } from "../lib/cn";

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
    <span
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-pilula px-3 text-[0.8125rem] font-bold text-dark",
        corDoPilar[pilar].tom16,
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-redondo",
          corDoPilar[pilar].preenchimento,
        )}
      />
      {nome} · {tema}
    </span>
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
  const valor = Math.round(Math.min(1, Math.max(0, fracao)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valor}
      className={cn(
        "h-2 w-full overflow-hidden rounded-pilula bg-cinza-100",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-pilula transition-[width] duration-[420ms] ease-mind",
          corDoPilar[pilar].preenchimento,
        )}
        style={{ width: `${valor}%` }}
      />
    </div>
  );
}
