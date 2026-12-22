import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

import type { CursorPagina } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { motivoDaFalha, type Resultado } from "@/lib/chamada";

/** Quantos itens cada página pede nas listas do aluno. */
export const TAMANHO_PAGINA = 20;

export interface Pagina<T, Cursor extends CursorPagina = CursorPagina> {
  readonly itens: readonly T[];
  readonly proximoCursor: Cursor | null;
}

/**
 * Uma lista que começa com a primeira página e cresce com "Carregar mais".
 * `buscar` pede a página que continua do cursor e devolve o resultado como
 * valor; a falha fica visível, com a causa, e a pessoa tenta de novo pelo
 * mesmo botão.
 */
export const usePaginas = <T, Cursor extends CursorPagina>(
  primeira: Pagina<T, Cursor>,
  buscar: (cursor: Cursor) => Promise<Resultado<Pagina<T, Cursor>>>,
) => {
  const [itens, setItens] = useState<readonly T[]>(primeira.itens);
  const [cursor, setCursor] = useState(primeira.proximoCursor);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregarMais = async () => {
    if (cursor === null) return;
    setCarregando(true);
    setErro(null);
    const resultado = await buscar(cursor);
    setCarregando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("carregar mais", resultado));
      return;
    }
    const pagina = resultado.valor;
    setItens((atuais) => [...atuais, ...pagina.itens]);
    setCursor(pagina.proximoCursor);
  };

  /** Recomeça da primeira página, depois de algo que muda a lista inteira. */
  const recomecar = (pagina: Pagina<T, Cursor>) => {
    setItens(pagina.itens);
    setCursor(pagina.proximoCursor);
    setErro(null);
  };

  // Quando a tela relê a primeira página (depois de uma ação), a lista
  // recomeça dela.
  useEffect(() => recomecar(primeira), [primeira]);

  return {
    itens,
    setItens,
    temMais: cursor !== null,
    carregando,
    erro,
    carregarMais,
    recomecar,
  };
};

/** O botão ao pé da lista; some quando não há mais. */
export function CarregarMais({
  temMais,
  carregando,
  erro,
  carregarMais,
}: {
  temMais: boolean;
  carregando: boolean;
  erro: string | null;
  carregarMais: () => Promise<void>;
}) {
  if (!temMais) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        variant="outline"
        onClick={() => void carregarMais()}
        disabled={carregando}
      >
        {carregando ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : null}
        Carregar mais
      </Button>
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
