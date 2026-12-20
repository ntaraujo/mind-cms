import { useEffect, useRef, useState } from "react";

import type {
  AulaId,
  BlocoAula,
  ClienteContrato,
  Pilar,
  ProgressoAula,
  ResultadoAcaoProgresso,
  TrechoAssistido,
} from "@mind/contrato";

import { chamar } from "@/contrato/erros";
import { porcentagem } from "@/lib/formato";

import { BarraProgresso } from "./pilar";

type ProgressoVideo = Extract<ProgressoAula, { tipo: "video" }>;
type BlocoVideo = Extract<BlocoAula, { tipo: "video" }>;

/** Um trecho contínuo é enviado quando passa deste tamanho, sem esperar a pausa. */
const SEGUNDOS_POR_ENVIO = 10;
/** Salto maior que isto entre dois `timeupdate` é busca, não reprodução. */
const SALTO_MAXIMO = 2;

/**
 * Player da aula de vídeo. O avanço vai para o contrato a partir dos eventos
 * do próprio player (reprodução, pausa, fim, busca, sair da página), nunca por
 * intervalo. Só trechos realmente assistidos contam; pular para o fim não
 * conclui a aula.
 */
export function PlayerAula({
  cliente,
  aulaId,
  titulo,
  pilar,
  video,
  progresso,
  aoRegistrar,
}: {
  cliente: ClienteContrato;
  aulaId: AulaId;
  titulo: string;
  pilar: Pilar;
  video: BlocoVideo;
  progresso: ProgressoVideo;
  aoRegistrar: (resultado: ResultadoAcaoProgresso) => void;
}) {
  const elemento = useRef<HTMLVideoElement>(null);
  const [atual, setAtual] = useState(progresso);
  const [erro, setErro] = useState<string | null>(null);
  const aoRegistrarRef = useRef(aoRegistrar);
  aoRegistrarRef.current = aoRegistrar;

  useEffect(() => setAtual(progresso), [progresso]);

  useEffect(() => {
    const player = elemento.current;
    if (player === null) return;
    let inicio: number | null = null;
    let ultimo = 0;
    let pendentes: TrechoAssistido[] = [];
    let fila: Promise<void> = Promise.resolve();

    const fechar = () => {
      if (inicio !== null && ultimo > inicio) {
        pendentes.push({ inicioSegundos: inicio, fimSegundos: ultimo });
      }
      inicio = player.paused ? null : ultimo;
    };

    const enviar = () => {
      fechar();
      const trechos = pendentes;
      pendentes = [];
      const posicaoSegundos = player.currentTime;
      if (trechos.length === 0) return;
      fila = fila
        .then(async () => {
          const resultado = await chamar(
            cliente.progresso.registrarAvancoVideo({
              aulaId,
              posicaoSegundos,
              trechos,
            }),
          );
          if (!resultado.ok) {
            setErro(
              `Não conseguimos registrar o seu avanço: ${resultado.mensagem}`,
            );
            return;
          }
          setErro(null);
          if (resultado.valor.progresso.tipo === "video")
            setAtual(resultado.valor.progresso);
          aoRegistrarRef.current(resultado.valor);
        })
        .catch((causa: unknown) => {
          // A falha fica visível com a causa original; o próximo envio segue na fila.
          setErro(
            `Não conseguimos registrar o seu avanço: ${causa instanceof Error ? causa.message : String(causa)}`,
          );
        });
    };

    const aoTocar = () => {
      inicio = player.currentTime;
      ultimo = player.currentTime;
    };
    const aoAvancar = () => {
      const agora = player.currentTime;
      if (inicio === null) return;
      if (agora >= ultimo && agora - ultimo <= SALTO_MAXIMO) {
        ultimo = agora;
        if (ultimo - inicio >= SEGUNDOS_POR_ENVIO) enviar();
      } else {
        fechar();
        inicio = agora;
        ultimo = agora;
      }
    };
    const aoBuscar = () => {
      fechar();
      inicio = null;
    };
    const aoTerminarBusca = () => {
      if (!player.paused) aoTocar();
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") enviar();
    };

    player.addEventListener("play", aoTocar);
    player.addEventListener("timeupdate", aoAvancar);
    player.addEventListener("pause", enviar);
    player.addEventListener("ended", enviar);
    player.addEventListener("seeking", aoBuscar);
    player.addEventListener("seeked", aoTerminarBusca);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", enviar);
    return () => {
      enviar();
      player.removeEventListener("play", aoTocar);
      player.removeEventListener("timeupdate", aoAvancar);
      player.removeEventListener("pause", enviar);
      player.removeEventListener("ended", enviar);
      player.removeEventListener("seeking", aoBuscar);
      player.removeEventListener("seeked", aoTerminarBusca);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", enviar);
    };
  }, [cliente, aulaId]);

  const retomar = () => {
    const player = elemento.current;
    if (player === null || atual.situacao === "concluida") return;
    if (
      atual.posicaoSegundos > 1 &&
      atual.posicaoSegundos < video.duracaoSegundos - 2
    ) {
      player.currentTime = atual.posicaoSegundos;
    }
  };

  const meta = Math.round(atual.fracaoParaConcluir * 100);
  return (
    <figure className="flex flex-col gap-3">
      <video
        ref={elemento}
        controls
        preload="metadata"
        playsInline
        onLoadedMetadata={retomar}
        aria-label={`Vídeo da aula: ${titulo}`}
        className="aspect-video w-full rounded-cartao bg-dark"
        src={video.url}
      >
        <track
          kind="captions"
          srcLang="pt-BR"
          label="Português"
          src={video.legendasUrl}
        />
      </video>
      <figcaption className="flex flex-col gap-2">
        <div className="relative">
          <BarraProgresso
            fracao={atual.fracaoAssistida}
            pilar={pilar}
            rotulo="Quanto do vídeo você já assistiu"
          />
          <span
            aria-hidden
            title={`Meta: ${meta}%`}
            className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-pilula bg-primary"
            style={{ left: `${meta}%` }}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {atual.situacao === "concluida"
            ? "Você pode rever o vídeo quando quiser."
            : `Você assistiu ${porcentagem(atual.fracaoAssistida)}. A aula é concluída automaticamente a partir de ${meta}% assistidos; trechos pulados não contam.`}
        </p>
        <p role="status" className="sr-only">
          {atual.situacao === "concluida" ? "Aula concluída." : ""}
        </p>
        {erro === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            {erro}
          </p>
        )}
      </figcaption>
    </figure>
  );
}
