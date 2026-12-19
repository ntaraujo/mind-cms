import type { BlocoAula, Pilar } from "@mind/contrato";

import { Card, CardHeader, CardTitle } from "@/componentes/ui/card";
import { Separator } from "@/componentes/ui/separator";
import { cn } from "@/lib/utils";
import { corDoPilar } from "./pilar";

type Bloco<T extends BlocoAula["tipo"]> = Extract<BlocoAula, { tipo: T }>;

export function BlocoTexto({ bloco }: { bloco: Bloco<"texto"> }) {
  return (
    <div className="leitura flex flex-col gap-4">
      {bloco.titulo === null ? null : (
        <h3 className="text-titulo-3">{bloco.titulo}</h3>
      )}
      {bloco.paragrafos.map((paragrafo, indice) => (
        <p key={indice} className="text-corpo">
          {paragrafo}
        </p>
      ))}
    </div>
  );
}

export function BlocoAplique({
  bloco,
  pilar,
}: {
  bloco: Bloco<"aplique">;
  pilar: Pilar;
}) {
  return (
    <Card className={cn("gap-5 md:p-8", corDoPilar[pilar].tom16)}>
      <CardHeader>
        <p className="rotulo">Aplique esta semana</p>
        <CardTitle asChild>
          <h3>{bloco.titulo}</h3>
        </CardTitle>
      </CardHeader>
      <ol className="flex flex-col gap-3">
        {bloco.passos.map((passo, indice) => (
          <li key={indice} className="flex gap-4 rounded-quadro bg-card p-4">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-redondo bg-primary text-sm font-black text-primary-foreground"
            >
              {indice + 1}
            </span>
            <span className="pt-1">{passo}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function BlocoReflita({ bloco }: { bloco: Bloco<"reflita"> }) {
  return (
    <Card className="superficie-escura gap-4 bg-dark text-light md:p-10">
      <p className="text-sm font-bold tracking-[0.04em] text-coral uppercase">
        Pergunta para refletir
      </p>
      <h3 className="max-w-[30ch] text-titulo-3 md:text-titulo-2">
        {bloco.pergunta}
      </h3>
      <p className="text-sm text-cinza-100">
        Sem pressa e sem resposta certa. Volte a esta pergunta depois de
        aplicar.
      </p>
    </Card>
  );
}

export function BlocoReferencias({ bloco }: { bloco: Bloco<"referencias"> }) {
  return (
    <div className="flex flex-col gap-3">
      <Separator />
      <h2 className="text-sm font-bold">Referências</h2>
      <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
        {bloco.itens.map((item, indice) => (
          <li key={indice}>
            {item.autoria} ({item.ano}). <cite>{item.titulo}</cite>.
          </li>
        ))}
      </ul>
    </div>
  );
}
