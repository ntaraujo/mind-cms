import type { PontoSerie, Serie } from "@mind/contrato";
import { Bar, BarChart, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/componentes/ui/chart";
import { formatarDataCurta } from "@/lib/formato";

const UMA_SEMANA = 7 * 86_400_000;

const semanasDo = (ponto: PontoSerie) =>
  Math.max(
    1,
    Math.round((Date.parse(ponto.fim) - Date.parse(ponto.inicio)) / UMA_SEMANA),
  );

const config = {
  valor: { label: "Por semana", color: "var(--color-foreground)" },
} satisfies ChartConfig;

/**
 * Barras de um número ao longo do período, uma por trecho. Um trecho de várias
 * semanas (juntado para chegar ao mínimo de pessoas) mostra a média por
 * semana na altura; a dica dá o total e as datas do trecho.
 */
export function GraficoSerie({
  serie,
  descrever,
}: {
  serie: Serie;
  /** Frase de um trecho, para a dica e para leitor de tela. */
  descrever: (ponto: PontoSerie) => string;
}) {
  if (serie === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Sem gráfico: os grupos do período são pequenos demais.
      </p>
    );
  }
  const dados = serie.map((ponto) => ({
    inicio: ponto.inicio,
    valor: ponto.valor / semanasDo(ponto),
  }));
  const trechoDe = (rotulo: unknown) =>
    serie.find((ponto) => ponto.inicio === rotulo);

  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="sr-only">
        {serie.map(descrever).join("; ")}
      </figcaption>
      <ChartContainer config={config} className="aspect-auto h-[72px] w-full">
        <BarChart
          data={dados}
          margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={2}
          accessibilityLayer
        >
          <XAxis dataKey="inicio" hide />
          <YAxis hide />
          <ChartTooltip
            cursor
            content={({ active, label }) => {
              const trecho = trechoDe(label);
              if (!active || trecho === undefined) return null;
              return (
                <ChartTooltipContent
                  titulo={`${formatarDataCurta(trecho.inicio)} a ${formatarDataCurta(trecho.fim)}`}
                >
                  {descrever(trecho)}
                </ChartTooltipContent>
              );
            }}
          />
          <Bar
            dataKey="valor"
            fill="var(--color-valor)"
            radius={3}
            isAnimationActive={false}
            activeBar={{ fill: "var(--color-coral)" }}
          />
        </BarChart>
      </ChartContainer>
      <p
        aria-hidden
        className="flex justify-between text-xs text-muted-foreground"
      >
        {/* O começo do primeiro trecho e o fim do último, dos que vieram. */}
        {serie.slice(0, 1).map((primeiro) => (
          <span key="inicio">{formatarDataCurta(primeiro.inicio)}</span>
        ))}
        {serie.slice(-1).map((ultimo) => (
          <span key="fim">{formatarDataCurta(ultimo.fim)}</span>
        ))}
      </p>
    </figure>
  );
}
