import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMatch, useRouterState } from "@tanstack/react-router";
import { LoaderCircle, MessageCircleQuestion, X } from "lucide-react";

import type { AulaId, ClienteContrato, ConversaTutor } from "@mind/contrato";
import { Cause, Effect, Fiber } from "effect";

import { PainelTutor } from "@/componentes/tutor";
import { Button } from "@/componentes/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/componentes/ui/sheet";
import { daPromessa } from "@/lib/operacao-tela";
import { comPrazo } from "@/lib/prazo";
import { useNoComputador } from "@/lib/tela";
import { cn } from "@/lib/utils";

type Historico =
  | { readonly fase: "carregando" }
  | { readonly fase: "pronto"; readonly conversa: ConversaTutor | null }
  | { readonly fase: "falhou"; readonly motivo: string };

/** A conversa do painel: continua a mais recente, como a página do tutor. */
function ConversaDoPainel({
  cliente,
  aulaId,
  cabecalho,
  acoes,
}: {
  cliente: ClienteContrato;
  aulaId: AulaId | null;
  cabecalho: ReactNode;
  acoes: ReactNode;
}) {
  const [historico, setHistorico] = useState<Historico>({
    fase: "carregando",
  });

  useEffect(() => {
    // Só a conversa mais recente: é a que continua no painel. Toda falha,
    // inclusive o prazo, termina em "falhou" com a causa.
    const leitura = Effect.runFork(
      daPromessa(() =>
        comPrazo(20_000, "Prazo esgotado ao abrir a conversa", (signal) =>
          cliente.tutor.historico({ limite: 1, cursor: null }, { signal }),
        ),
      ).pipe(
        Effect.matchCause({
          onFailure: (causa) => {
            const falha = Cause.squash(causa);
            setHistorico({
              fase: "falhou",
              motivo: falha instanceof Error ? falha.message : String(falha),
            });
          },
          onSuccess: ({ itens: [ultima] }) =>
            setHistorico({
              fase: "pronto",
              conversa: ultima === undefined ? null : ultima,
            }),
        }),
      ),
    );
    return () => {
      Effect.runFork(Fiber.interrupt(leitura));
    };
  }, [cliente]);

  switch (historico.fase) {
    case "carregando":
    case "falhou":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            {cabecalho}
            {acoes}
          </div>
          {historico.fase === "carregando" ? (
            <p
              role="status"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground"
            >
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Abrindo a conversa.
            </p>
          ) : (
            <div role="alert" className="flex flex-col gap-1 text-sm">
              <p className="font-bold">
                Não conseguimos abrir a conversa agora. Feche e tente de novo.
              </p>
              <p className="text-muted-foreground">{historico.motivo}</p>
            </div>
          )}
        </div>
      );
    case "pronto":
      return (
        <PainelTutor
          key={aulaId === null ? "geral" : aulaId}
          cliente={cliente}
          aulaId={aulaId}
          conversaInicial={historico.conversa}
          cabecalho={cabecalho}
          acoes={acoes}
          largura="painel"
        />
      );
  }
}

/**
 * Largura do Tutor ao lado no computador. A coluna existe sempre no layout
 * (zero quando fechado), para a página encolher e crescer com transição.
 */
const LARGURA_TUTOR = "min(26rem,40vw)";
export const colunasDoTutor = (aberto: boolean) =>
  aberto ? "md:[--tutor:min(26rem,40vw)]" : "md:[--tutor:0px]";

const descricao = (aulaId: AulaId | null) =>
  aulaId === null
    ? "Respostas só das aulas e dos documentos de apoio, com a fonte."
    : "Com a aula aberta como contexto. Respostas só das aulas e dos documentos de apoio, com a fonte.";

/**
 * O Tutor fica num botão fixo no canto inferior direito de toda tela do
 * aluno. No computador ele abre ao lado e a página encolhe para caber, tudo
 * continua à vista e usável; no celular ele cobre a tela. Dentro de uma
 * aula, a aula entra como contexto da pergunta.
 */
export function TutorFlutuante({
  cliente,
  aberto,
  aoMudar,
}: {
  cliente: ClienteContrato;
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
}) {
  const aulaAberta = useMatch({
    from: "/_aluno/aulas/$aulaId",
    shouldThrow: false,
  });
  const naPaginaDoTutor = useRouterState({
    select: (estado) => estado.location.pathname.startsWith("/tutor"),
  });
  const noComputador = useNoComputador();
  // Depois de aberta uma vez, a conversa fica montada: fechar não a perde.
  const [montado, setMontado] = useState(false);
  const painelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (aberto) setMontado(true);
  }, [aberto]);
  useEffect(() => {
    if (naPaginaDoTutor) aoMudar(false);
  }, [naPaginaDoTutor, aoMudar]);
  // Ao abrir ao lado, o foco vai para a caixa de pergunta.
  useEffect(() => {
    if (!aberto || !noComputador || !montado) return;
    const caixa = painelRef.current?.querySelector("textarea");
    if (caixa !== null && caixa !== undefined) caixa.focus();
  }, [aberto, noComputador, montado]);

  if (naPaginaDoTutor) return null;
  const aulaId = aulaAberta === undefined ? null : aulaAberta.params.aulaId;

  // Botão redondo e pequeno, na faixa da direita que a página deixa livre
  // no computador. No celular a barra de baixo já tem o Tutor; o botão
  // aparece só na aula, onde ela entra como contexto da pergunta.
  const botao =
    aberto || (!noComputador && aulaId === null) ? null : (
      <Button
        size="icon"
        onClick={() => aoMudar(true)}
        aria-expanded={false}
        aria-label="Abrir o Tutor"
        title="Tutor"
        className="fixed right-4 bottom-20 z-40 size-12 rounded-redondo shadow-flutuante md:right-5 md:bottom-6 md:size-14"
      >
        <MessageCircleQuestion aria-hidden className="size-6" />
      </Button>
    );

  if (!noComputador) {
    return (
      <>
        {botao}
        <Sheet open={aberto} onOpenChange={aoMudar}>
          <SheetContent
            side="right"
            fecharNoCanto={false}
            className="w-full gap-0 p-5 sm:max-w-md"
          >
            <ConversaDoPainel
              cliente={cliente}
              aulaId={aulaId}
              cabecalho={
                // O mesmo topo enxuto da página do Tutor: só o nome. A
                // explicação fica para o leitor de tela.
                <div className="flex min-h-11 items-center">
                  <SheetTitle className="text-lg font-black tracking-[-0.02em]">
                    Tutor<span className="text-coral">.</span>
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    {descricao(aulaId)}
                  </SheetDescription>
                </div>
              }
              // O X fica na linha do cabeçalho, ao lado do menu da conversa,
              // com o mesmo tamanho e a mesma altura.
              acoes={
                <SheetClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Fechar o Tutor"
                    title="Fechar"
                  >
                    <X aria-hidden />
                  </Button>
                </SheetClose>
              }
            />
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <>
      {botao}
      <aside
        ref={painelRef}
        aria-label="Tutor"
        inert={!aberto}
        onKeyDown={(evento) => {
          if (evento.key === "Escape") aoMudar(false);
        }}
        className={cn(
          "sticky top-0 h-dvh overflow-hidden bg-background transition-shadow duration-300",
          aberto && "shadow-flutuante",
        )}
      >
        <div
          style={{ width: LARGURA_TUTOR }}
          className="flex h-full flex-col px-5 py-4"
        >
          {montado ? (
            <ConversaDoPainel
              cliente={cliente}
              aulaId={aulaId}
              cabecalho={
                <div className="flex flex-col gap-1">
                  <h2 className="text-titulo-3">Tutor</h2>
                  <p className="text-xs text-muted-foreground">
                    {descricao(aulaId)}
                  </p>
                </div>
              }
              acoes={
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => aoMudar(false)}
                  aria-label="Fechar o Tutor"
                  title="Fechar (Esc)"
                >
                  <X aria-hidden />
                </Button>
              }
            />
          ) : null}
        </div>
      </aside>
    </>
  );
}
