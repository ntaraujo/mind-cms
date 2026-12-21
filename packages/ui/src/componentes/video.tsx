import { useEffect, useRef, useState } from "react";
import { I18nProvider } from "@videojs/react/i18n";
import { NeutralVideoSkin, Video, VideoPlayer } from "@videojs/react/video";
import "@videojs/react/video/neutral-skin.css";
import { RotateCcw } from "lucide-react";

import type {
  AulaId,
  BlocoAula,
  ClienteContrato,
  Pilar,
  ProgressoAula,
  ResultadoAcaoProgresso,
  TrechoAssistido,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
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
  // A falha ao carregar o vídeo é da mídia, não do avanço: tem aviso próprio.
  const [falhaMidia, setFalhaMidia] = useState(false);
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

  useEffect(() => {
    if (player === null) return;
    const aoFalhar = () => {
      // A causa técnica fica no console; a pessoa vê a mensagem em português.
      console.error("Falha ao carregar o vídeo da aula", player.error);
      setFalhaMidia(true);
    };
    const aoCarregar = () => setFalhaMidia(false);
    player.addEventListener("error", aoFalhar);
    player.addEventListener("loadeddata", aoCarregar);
    return () => {
      player.removeEventListener("error", aoFalhar);
      player.removeEventListener("loadeddata", aoCarregar);
    };
  }, [player]);

  // No celular, a tela cheia gira para deitado, para o vídeo ocupar a tela
  // toda; ao sair, a tela volta a seguir o aparelho. O navegador decide se
  // aceita: o Chrome do Android aceita; o Safari do iPhone não tem a trava e
  // usa o próprio player, que gira quando a pessoa deita o celular.
  useEffect(() => {
    if (player === null) return;
    const toque = window.matchMedia("(pointer: coarse)");
    const orientacao = screen.orientation;
    if (typeof orientacao.lock !== "function") return;
    let travada = false;
    const aoMudarTelaCheia = () => {
      const cheia = document.fullscreenElement;
      if (cheia !== null && cheia.contains(player)) {
        if (!toque.matches || player.videoWidth < player.videoHeight) return;
        orientacao.lock("landscape").then(
          () => {
            // Se a pessoa saiu da tela cheia antes de a trava chegar, solta.
            if (document.fullscreenElement === null) orientacao.unlock();
            else travada = true;
          },
          (causa: unknown) => {
            // A tela cheia continua; só não gira. A causa fica no console.
            console.warn("O navegador não girou a tela do vídeo", causa);
          },
        );
        return;
      }
      if (travada) {
        orientacao.unlock();
        travada = false;
      }
    };
    document.addEventListener("fullscreenchange", aoMudarTelaCheia);
    return () => {
      document.removeEventListener("fullscreenchange", aoMudarTelaCheia);
      if (travada) orientacao.unlock();
    };
  }, [player]);

  const tentarDeNovo = () => {
    if (player === null) return;
    setFalhaMidia(false);
    player.load();
  };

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
      <div className="relative">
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
        {falhaMidia ? (
          <div
            role="alert"
            className="superficie-escura absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 rounded-cartao bg-dark p-6 text-center text-light"
          >
            <p className="font-bold">Não foi possível carregar o vídeo.</p>
            <Button variant="secondary" size="sm" onClick={tentarDeNovo}>
              <RotateCcw aria-hidden />
              Tentar de novo
            </Button>
          </div>
        ) : null}
      </div>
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
