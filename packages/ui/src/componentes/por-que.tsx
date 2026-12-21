import { useState } from "react";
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

type Explicacao =
  | { readonly fase: "fechada" }
  | { readonly fase: "carregando" }
  | { readonly fase: "pronta"; readonly texto: string }
  | { readonly fase: "falhou"; readonly motivo: string };

/**
 * "Por que estou vendo isso?": pede à Privacidade a explicação da origem do
 * item. O aluno vê a camada e o texto que quem definiu escolheu mostrar.
 */
export function PorQueEstouVendo({
  cliente,
  itemId,
  origem,
  assunto,
  forma,
}: {
  cliente: ClienteContrato;
  itemId: string;
  origem: Origem;
  /** Do que se trata, para o título do diálogo e o leitor de tela. */
  assunto: string;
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
      cliente.privacidade.explicarItem({
        itemId,
        camada: origem.camada,
        textoVisivel: origem.textoVisivel,
      }),
    );
    setExplicacao(
      resultado.ok
        ? { fase: "pronta", texto: resultado.valor.explicacao }
        : { fase: "falhou", motivo: resultado.mensagem },
    );
  };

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
            <span className="sr-only"> ({assunto})</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            title="Por que estou vendo isso?"
            aria-label={`Por que estou vendo isso? (${assunto})`}
            className="relative z-10 shrink-0 text-current opacity-70 hover:bg-current/10 hover:opacity-100"
          >
            <CircleHelp aria-hidden />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Por que você vê {assunto}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-3 text-base">
              {explicacao.fase === "carregando" ? (
                <p className="inline-flex items-center gap-2">
                  <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  Buscando a origem deste item.
                </p>
              ) : null}
              {explicacao.fase === "pronta" ? <p>{explicacao.texto}</p> : null}
              {explicacao.fase === "falhou" ? (
                <p role="alert">
                  Não conseguimos explicar agora: {explicacao.motivo}
                </p>
              ) : null}
              <p className="text-sm">
                Você pode pedir mais detalhes ou corrigir seus dados em Perfil e
                privacidade.
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
