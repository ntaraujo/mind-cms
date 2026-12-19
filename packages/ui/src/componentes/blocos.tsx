import type { BlocoAula, Pilar } from "@mind/contrato";

import { cn } from "@/lib/utils";
import { corDoPilar } from "./pilar";

type Bloco<T extends BlocoAula["tipo"]> = Extract<BlocoAula, { tipo: T }>;

export function BlocoTexto({ bloco }: { bloco: Bloco<"texto"> }) {
  return (
    <div className="leitura flex flex-col gap-4">
      {bloco.titulo === null ? null : (
        <h3 className="text-titulo-3">{bloco.titulo}</h3>
      )}
      {bloco.paragrafos.map((paragrafo) => (
        <p key={paragrafo} className="text-corpo">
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
    <div
      className={cn(
        "flex flex-col gap-5 rounded-cartao p-6 md:p-8",
        corDoPilar[pilar].tom16,
      )}
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold uppercase tracking-[0.04em]">
          Aplique esta semana
        </p>
        <h3 className="text-titulo-3 md:text-[1.5rem]">{bloco.titulo}</h3>
      </div>
      <ol className="flex flex-col gap-3">
        {bloco.passos.map((passo, indice) => (
          <li key={passo} className="flex gap-4 rounded-quadro bg-light p-4">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-redondo bg-dark text-sm font-black text-light"
            >
              {indice + 1}
            </span>
            <span className="pt-1">{passo}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function BlocoReflita({ bloco }: { bloco: Bloco<"reflita"> }) {
  return (
    <div className="superficie-escura flex flex-col gap-4 rounded-cartao bg-dark p-6 text-light md:p-10">
      <p className="text-sm font-bold uppercase tracking-[0.04em] text-coral">
        Reflita
      </p>
      <p className="max-w-[30ch] text-titulo-3 md:text-titulo-2">
        {bloco.pergunta}
      </p>
      <p className="text-sm text-cinza-100">
        Sem pressa e sem resposta certa. Volte a esta pergunta depois de
        aplicar.
      </p>
    </div>
  );
}

export function BlocoReferencias({ bloco }: { bloco: Bloco<"referencias"> }) {
  return (
    <div className="flex flex-col gap-2 border-t border-cinza-100 pt-5">
      <h3 className="text-sm font-bold">Referências</h3>
      <ul className="flex flex-col gap-1 text-sm text-cinza-300">
        {bloco.itens.map((item) => (
          <li key={`${item.autoria}-${item.ano}`}>
            {item.autoria} ({item.ano}). <cite>{item.titulo}</cite>.
          </li>
        ))}
      </ul>
    </div>
  );
}
