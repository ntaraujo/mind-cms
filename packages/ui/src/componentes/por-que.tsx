import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CircleHelp, LoaderCircle } from "lucide-react";

import type { ClienteContrato, Origem } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/componentes/ui/dialog";
import { chamar } from "@/contrato/erros";
import { comPrazo } from "@/lib/prazo";

type Explicacao =
  | { readonly fase: "fechada" }
  | { readonly fase: "carregando" }
  | { readonly fase: "pronta"; readonly texto: string }
  | { readonly fase: "falhou"; readonly motivo: string };

/**
 * "Por que estou vendo isso?": mostra o motivo concreto do item, quando a
 * tela o tem, e pede à Privacidade a origem registrada (a camada e o texto
 * que quem definiu escolheu mostrar).
 */
export function PorQueEstouVendo({
  cliente,
  itemId,
  origem,
  titulo,
  item,
  motivo,
  forma,
}: {
  cliente: ClienteContrato;
  itemId: string;
  origem: Origem;
  /** Pergunta curta do diálogo, pelo tipo do item: "Por que esta aula". */
  titulo: string;
  /** O nome do item, mostrado como subtítulo e lido pelo leitor de tela. */
  item: string;
  /**
   * O motivo concreto que a tela já conhece pelos dados do item, ou `null`
   * quando só a origem registrada explica.
   */
  motivo: string | null;
  /**
   * `botao` escreve a pergunta; `icone` mostra só o ícone, para telas com
   * vários itens, onde a pergunta repetida em cada um vira ruído.
   */
  forma: "botao" | "icone";
}) {
  const [explicacao, setExplicacao] = useState<Explicacao>({
    fase: "fechada",
  });

  const abrir = async (aberto: boolean) => {
    if (!aberto) {
      setExplicacao({ fase: "fechada" });
      return;
    }
    setExplicacao({ fase: "carregando" });
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao carregar a explicação", (signal) =>
        cliente.privacidade.explicarItem(
          { itemId, camada: origem.camada, textoVisivel: origem.textoVisivel },
          { signal },
        ),
      ),
    );
    if (!resultado.ok) {
      console.error(`Explicação do item ${itemId}: ${resultado.mensagem}`);
    }
    setExplicacao(
      resultado.ok
        ? { fase: "pronta", texto: resultado.valor.explicacao }
        : { fase: "falhou", motivo: resultado.mensagem },
    );
  };

  const origemRegistrada = (
    <>
      {explicacao.fase === "carregando" ? (
        <span className="inline-flex items-center gap-2">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Buscando a origem deste item.
        </span>
      ) : null}
      {explicacao.fase === "pronta" ? explicacao.texto : null}
      {explicacao.fase === "falhou" ? (
        <span role="alert">Não conseguimos buscar a origem agora.</span>
      ) : null}
    </>
  );

  return (
    <Dialog
      open={explicacao.fase !== "fechada"}
      onOpenChange={(aberto) => void abrir(aberto)}
    >
      <DialogTrigger asChild>
        {/* Acima do link que cobre o cartão de curso, para o clique abrir o diálogo. */}
        {forma === "botao" ? (
          <Button
            variant="ghost"
            size="sm"
            className="relative z-10 w-fit px-3"
          >
            <CircleHelp aria-hidden />
            Por que estou vendo isso?
            <span className="sr-only"> ({item})</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            title="Por que estou vendo isso?"
            aria-label={`Por que estou vendo isso? (${item})`}
            className="relative z-10 shrink-0 text-current opacity-70 hover:bg-current/10 hover:opacity-100"
          >
            <CircleHelp aria-hidden />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="gap-6">
        <DialogHeader className="gap-2">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription className="line-clamp-2">{item}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {motivo === null ? (
            <p className="leitura text-base">{origemRegistrada}</p>
          ) : (
            <>
              <p className="leitura text-base">{motivo}</p>
              <div className="flex flex-col gap-1 rounded-quadro bg-cinza-50 p-4 text-sm">
                <span className="font-bold">Quem definiu</span>
                <span className="text-muted-foreground">
                  {origemRegistrada}
                </span>
              </div>
            </>
          )}
          <p className="text-sm text-muted-foreground">
            Para pedir mais detalhes ou corrigir seus dados, abra{" "}
            <Link
              to="/privacidade"
              className="font-bold text-foreground underline underline-offset-4"
            >
              Configurações e privacidade
            </Link>
            .
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
