import { useState, type ReactNode } from "react";

import { AvisoFalha } from "@/componentes/plataforma/estados";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";

/**
 * Pergunta antes de uma ação que não se desfaz. O diálogo espera a resposta
 * do servidor: fecha só no sucesso; na falha mostra o motivo e fica aberto.
 */
export function Confirmar({
  titulo,
  descricao,
  rotuloAcao,
  rotuloEnviando,
  perigosa = true,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string;
  descricao: ReactNode;
  rotuloAcao: string;
  rotuloEnviando: string;
  perigosa?: boolean;
  /** Devolve `null` no sucesso, ou o motivo da falha para mostrar. */
  aoConfirmar: () => Promise<string | null>;
  aoFechar: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent showCloseButton={false} className="md:max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
        <DialogFooter>
          <Button variant="outline" disabled={enviando} onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            variant={perigosa ? "destructive" : "default"}
            disabled={enviando}
            onClick={() => {
              setEnviando(true);
              setErro(null);
              void aoConfirmar().then((motivo) => {
                setEnviando(false);
                if (motivo === null) {
                  aoFechar();
                  return;
                }
                setErro(motivo);
              });
            }}
          >
            {enviando ? rotuloEnviando : rotuloAcao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
