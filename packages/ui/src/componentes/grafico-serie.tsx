import type { PontoSerie, Serie } from "@mind/contrato";

import { formatarDataCurta } from "@/lib/formato";
import { cn } from "@/lib/utils";

const UMA_SEMANA = 7 * 86_400_000;
const ALTURA = 72;

const semanasDo = (ponto: PontoSerie) =>
  Math.max(
    1,
    Math.round((Date.parse(ponto.fim) - Date.parse(ponto.inicio)) / UMA_SEMANA),
  );

/**
 * Barras de um número ao longo do período. Cada barra ocupa o tempo do seu
 * trecho; um trecho de várias semanas (juntado para chegar ao mínimo de
 * pessoas) mostra a média por semana na altura, e o total no texto.
 */
export function GraficoSerie({
  serie,
  descrever,
}: {
  serie: Serie;
  /** Frase de um trecho, para leitor de tela e para a dica do cursor. */
  descrever: (ponto: PontoSerie) => string;
}) {
  if (serie === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Sem gráfico: os grupos do período são pequenos demais.
      </p>
    );
  }
  const primeiro = serie[0];
  const ultimo = serie.at(-1);
  if (primeiro === undefined || ultimo === undefined) {
    throw new Error("Série do dashboard veio sem trechos");
  }
  const comeco = Date.parse(primeiro.inicio);
  const largura = Date.parse(ultimo.fim) - comeco;
  const maior = Math.max(
    1,
    ...serie.map((ponto) => ponto.valor / semanasDo(ponto)),
  );

  return (
    <figure className="flex flex-col gap-1">
      <svg
        role="img"
        aria-label={serie.map(descrever).join("; ")}
        viewBox={`0 0 1000 ${ALTURA}`}
        preserveAspectRatio="none"
        className="h-[72px] w-full overflow-visible"
      >
        {serie.map((ponto) => {
          const x = ((Date.parse(ponto.inicio) - comeco) / largura) * 1000;
          const w =
            ((Date.parse(ponto.fim) - Date.parse(ponto.inicio)) / largura) *
            1000;
          const altura =
            ponto.valor === 0
              ? 2
              : Math.max(4, (ponto.valor / semanasDo(ponto) / maior) * ALTURA);
          return (
            <rect
              key={ponto.inicio}
              x={x + 2}
              width={Math.max(1, w - 4)}
              y={ALTURA - altura}
              height={altura}
              rx={2}
              className={cn(
                "transition-colors duration-300 ease-mind",
                ponto.valor === 0
                  ? "fill-cinza-100"
                  : "fill-foreground/80 hover:fill-coral",
              )}
            >
              <title>{descrever(ponto)}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption
        aria-hidden
        className="flex justify-between text-xs text-muted-foreground"
      >
        <span>{formatarDataCurta(primeiro.inicio)}</span>
        <span>{formatarDataCurta(ultimo.fim)}</span>
      </figcaption>
    </figure>
  );
}
