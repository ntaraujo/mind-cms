import { useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/componentes/ui/dialog";

/**
 * Pede confirmação antes de uma ação que não volta, como excluir. A ação
 * devolve a mensagem de falha, que fica na própria janela.
 */
export function Confirmar({
  gatilho,
  titulo,
  children,
  rotuloAcao,
  aoConfirmar,
}: {
  gatilho: ReactNode;
  titulo: string;
  children: ReactNode;
  rotuloAcao: string;
  aoConfirmar: () => Promise<string | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const confirmar = async () => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const falha = await aoConfirmar();
    setEnviando(false);
    if (falha === null) setAberto(false);
    else setErro(falha);
  };

  return (
    <Dialog
      open={aberto}
      onOpenChange={(valor) => {
        setAberto(valor);
        setErro(null);
      }}
    >
      <DialogTrigger asChild>{gatilho}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            variant="destructive"
            aria-disabled={enviando}
            onClick={() => void confirmar()}
          >
            {enviando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : null}
            {rotuloAcao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
