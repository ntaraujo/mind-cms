import { useEffect, useState } from "react";
import { useMatch, useRouterState } from "@tanstack/react-router";
import { LoaderCircle, MessageCircleQuestion } from "lucide-react";

import type { AulaId, ClienteContrato, ConversaTutor } from "@mind/contrato";

import { PainelTutor } from "@/componentes/tutor";
import { Button } from "@/componentes/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/componentes/ui/sheet";
import { chamar } from "@/contrato/erros";

type Historico =
  | { readonly fase: "carregando" }
  | { readonly fase: "pronto"; readonly conversa: ConversaTutor | null }
  | { readonly fase: "falhou"; readonly motivo: string };

/** A conversa do painel: continua a mais recente, como a página do tutor. */
function ConversaDoPainel({
  cliente,
  aulaId,
}: {
  cliente: ClienteContrato;
  aulaId: AulaId | null;
}) {
  const [historico, setHistorico] = useState<Historico>({
    fase: "carregando",
  });

  useEffect(() => {
    let ativo = true;
    void chamar(cliente.tutor.historico(undefined)).then((resultado) => {
      if (!ativo) return;
      if (!resultado.ok) {
        console.error(`Histórico do tutor: ${resultado.mensagem}`);
        setHistorico({ fase: "falhou", motivo: resultado.mensagem });
        return;
      }
      const [ultima] = resultado.valor;
      setHistorico({
        fase: "pronto",
        conversa: ultima === undefined ? null : ultima,
      });
    });
    return () => {
      ativo = false;
    };
  }, [cliente]);

  switch (historico.fase) {
    case "carregando":
      return (
        <p
          role="status"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Abrindo a conversa.
        </p>
      );
    case "falhou":
      return (
        <p role="alert" className="text-sm font-bold">
          Não conseguimos abrir a conversa agora. Feche e tente de novo.
        </p>
      );
    case "pronto":
      return (
        <PainelTutor
          key={aulaId === null ? "geral" : aulaId}
          cliente={cliente}
          aulaId={aulaId}
          conversaInicial={historico.conversa}
        />
      );
  }
}

/**
 * O tutor fica num botão fixo no canto inferior direito de toda tela do
 * aluno e abre ao lado, sem tirar a pessoa de onde está. Dentro de uma aula,
 * a aula entra como contexto da pergunta.
 */
export function TutorFlutuante({ cliente }: { cliente: ClienteContrato }) {
  const aulaAberta = useMatch({
    from: "/_aluno/aulas/$aulaId",
    shouldThrow: false,
  });
  const naPaginaDoTutor = useRouterState({
    select: (estado) => estado.location.pathname.startsWith("/tutor"),
  });
  if (naPaginaDoTutor) return null;
  const aulaId = aulaAberta === undefined ? null : aulaAberta.params.aulaId;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="fixed right-4 bottom-20 z-40 h-14 px-5 shadow-flutuante md:right-8 md:bottom-8">
          <MessageCircleQuestion aria-hidden className="size-5" />
          Tutor
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Tutor</SheetTitle>
          <SheetDescription>
            {aulaId === null
              ? "Respostas só das aulas e dos documentos de apoio, com a fonte."
              : "Com a aula aberta como contexto. Respostas só das aulas e dos documentos de apoio, com a fonte."}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-5">
          <ConversaDoPainel cliente={cliente} aulaId={aulaId} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
