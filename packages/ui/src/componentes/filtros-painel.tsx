import type { Jornada } from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { ToggleGroup } from "@/componentes/ui/toggle-group";
import {
  periodosDoPainel,
  rotuloDoPeriodo,
  type RecortePainel,
} from "@/lib/periodo-painel";
import { cn } from "@/lib/utils";

/**
 * Período e jornada de uma tela do painel. O recorte mora no endereço; a
 * tela recebe o novo recorte e navega para ele.
 */
export function FiltrosDoPainel({
  recorte,
  jornadas,
  aoMudar,
}: {
  recorte: RecortePainel;
  jornadas: readonly Jornada[];
  aoMudar: (recorte: RecortePainel) => void;
}) {
  const escolherPeriodo = (valor: string) => {
    const periodo = periodosDoPainel.find((item) => item === valor);
    if (periodo === undefined) return;
    aoMudar({ ...recorte, periodo });
  };
  const escolherJornada = (valor: string) => {
    if (valor === "todas") {
      aoMudar({ ...recorte, jornada: "todas" });
      return;
    }
    const escolhida = jornadas.find((item) => item.id === valor);
    if (escolhida === undefined) return;
    aoMudar({ ...recorte, jornada: escolhida.id });
  };

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-8">
      <div className="flex flex-col gap-2">
        <p id="filtro-periodo" className="text-sm font-bold">
          Período
        </p>
        <ToggleGroup
          type="single"
          value={recorte.periodo}
          onValueChange={escolherPeriodo}
          aria-labelledby="filtro-periodo"
          variant="outline"
          size="default"
          spacing={2}
          className="flex-wrap justify-start"
          itens={periodosDoPainel.map((item) => ({
            valor: item,
            conteudo: rotuloDoPeriodo[item],
            desabilitado: false,
          }))}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p id="filtro-jornada" className="text-sm font-bold">
          Jornada
        </p>
        <ToggleGroup
          type="single"
          value={recorte.jornada}
          onValueChange={escolherJornada}
          aria-labelledby="filtro-jornada"
          variant="outline"
          size="default"
          spacing={2}
          className="flex-wrap justify-start"
          itens={[
            { valor: "todas", conteudo: "Todas", desabilitado: false },
            ...jornadas.map((item) => ({
              valor: item.id,
              desabilitado: false,
              conteudo: (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 rounded-redondo",
                      corDoPilar[item.pilar].preenchimento,
                    )}
                  />
                  {item.nome}
                </>
              ),
            })),
          ]}
        />
      </div>
    </div>
  );
}
