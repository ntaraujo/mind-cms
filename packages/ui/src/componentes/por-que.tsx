import { useState } from "react";
import { CircleHelp, LoaderCircle } from "lucide-react";

import type { ClienteContrato, OrigemRecomendacao } from "@mind/contrato";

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
 * item. A origem de Configuração já é pública, sem camada ou autor.
 */
export function PorQueEstouVendo({
  cliente,
  itemId,
  origem,
  assunto,
}: {
  cliente: ClienteContrato;
  itemId: string;
  origem: OrigemRecomendacao;
  /** Do que se trata, para o título do diálogo e o leitor de tela. */
  assunto: string;
}) {
  const [explicacao, setExplicacao] = useState<Explicacao>({
    fase: "fechada",
  });

  const abrir = async (aberto: boolean) => {
    if (!aberto) {
      setExplicacao({ fase: "fechada" });
      return;
    }
    if ("tipo" in origem) {
      setExplicacao({
        fase: "pronta",
        texto:
          origem.textoVisivel === null
            ? "Configuração"
            : `Configuração: ${origem.textoVisivel}`,
      });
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
        <Button variant="ghost" size="sm" className="relative z-10 w-fit px-3">
          <CircleHelp aria-hidden />
          Por que estou vendo isso?
          <span className="sr-only"> ({assunto})</span>
        </Button>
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
