import { useEffect, useRef, useState } from "react";
import { I18nProvider } from "@videojs/react/i18n";
import { NeutralVideoSkin, Video, VideoPlayer } from "@videojs/react/video";
import "@videojs/react/video/neutral-skin.css";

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
import { cn } from "@/lib/utils";

type ProgressoVideo = Extract<ProgressoAula, { tipo: "video" }>;
type BlocoVideo = Extract<BlocoAula, { tipo: "video" }>;

/** Um trecho contínuo é enviado quando passa deste tamanho, sem esperar a pausa. */
const SEGUNDOS_POR_ENVIO = 10;
/** Salto maior que isto entre dois `timeupdate` é busca, não reprodução. */
const SALTO_MAXIMO = 2;

/** O player na cor da jornada, com os tokens do design. */
const temaDoPlayer: Readonly<Record<Pilar, string>> = {
  flow: "[--media-accent-color:var(--color-coral)] [--media-accent-text-color:var(--color-dark)]",
  focus:
    "[--media-accent-color:var(--color-roxo)] [--media-accent-text-color:var(--color-light)]",
  mastery:
    "[--media-accent-color:var(--color-verde)] [--media-accent-text-color:var(--color-dark)]",
};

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
  // O elemento chega quando o Video.js o monta; os ouvintes dependem dele.
  const [player, setPlayer] = useState<HTMLVideoElement | null>(null);
  const [atual, setAtual] = useState(progresso);
  const [erro, setErro] = useState<string | null>(null);
  const aoRegistrarRef = useRef(aoRegistrar);
  aoRegistrarRef.current = aoRegistrar;

  useEffect(() => setAtual(progresso), [progresso]);

  useEffect(() => {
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
  }, [player, cliente, aulaId]);

  const retomar = () => {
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
    <figure className="flex flex-col gap-2">
      <I18nProvider locale="pt-BR">
        <VideoPlayer>
          <NeutralVideoSkin
            className={cn(
              "aspect-video w-full [--media-border-radius:var(--radius-cartao)] [--media-focus-ring-color:var(--color-dark)] [--media-font-family:var(--font-sans)]",
              temaDoPlayer[pilar],
            )}
          >
            <Video
              ref={setPlayer}
              preload="metadata"
              playsInline
              onLoadedMetadata={retomar}
              aria-label={`Vídeo da aula: ${titulo}`}
              src={video.url}
              fallback={null}
            >
              <track
                kind="captions"
                srcLang="pt-BR"
                label="Português"
                src={video.legendasUrl}
              />
            </Video>
          </NeutralVideoSkin>
        </VideoPlayer>
      </I18nProvider>
      <figcaption className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">
          {atual.situacao === "concluida"
            ? "Aula concluída. Você pode rever o vídeo quando quiser."
            : `Você assistiu ${porcentagem(atual.fracaoAssistida)}. A aula é concluída a partir de ${meta}% assistidos, sem contar trechos pulados.`}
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
