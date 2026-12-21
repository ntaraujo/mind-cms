import { useCallback, useEffect, useId, useRef, useState } from "react";
import { I18nProvider } from "@videojs/react/i18n";
import { NeutralVideoSkin, Video, VideoPlayer } from "@videojs/react/video";
import "@videojs/react/video/neutral-skin.css";

import type {
  BlocoAula,
  Pilar,
  ProgressoAula,
  TrechoAssistido,
} from "@mind/contrato";

import { porcentagem } from "@/lib/formato";
import { cn } from "@/lib/utils";

type ProgressoVideo = Extract<ProgressoAula, { tipo: "video" }>;
type BlocoVideo = Extract<BlocoAula, { tipo: "video" }>;

export type FalhaAvancoVideo = {
  id: string;
  blocoId: BlocoVideo["id"];
  trechos: readonly TrechoAssistido[];
  posicaoSegundos: number;
  mensagem: string;
};

/** Um trecho contínuo é enviado quando passa deste tamanho, sem esperar a pausa. */
const SEGUNDOS_POR_ENVIO = 10;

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
  titulo,
  pilar,
  video,
  deslocamentoSegundos,
  progresso,
  falhasAvanco,
  enfileirar,
}: {
  titulo: string;
  pilar: Pilar;
  video: BlocoVideo;
  deslocamentoSegundos: number;
  progresso: ProgressoVideo;
  falhasAvanco: readonly FalhaAvancoVideo[];
  enfileirar: (dados: Omit<FalhaAvancoVideo, "mensagem">) => void;
}) {
  const [player, setPlayer] = useState<HTMLVideoElement | null>(null);
  const elemento = useRef<HTMLVideoElement>(null);
  const associarPlayer = useCallback((video: HTMLVideoElement | null) => {
    elemento.current = video;
    setPlayer(video);
  }, []);
  const instancia = useId();
  const sequencia = useRef(0);
  const [erroVideo, setErroVideo] = useState<string | null>(null);
  const [erroLegenda, setErroLegenda] = useState<string | null>(null);
  const [erroRetomada, setErroRetomada] = useState<string | null>(null);
  const [fonteVideo, setFonteVideo] = useState(video.url);
  const troca = useRef<{
    url: string;
    posicao: number;
    velocidade: number;
    reproduzir: boolean;
    restaurando: boolean;
  } | null>(null);
  const geracao = useRef(0);
  const intencao = useRef(false);
  const enviarAntesDaTroca = useRef<() => void>(() => {});
  const enfileirarRef = useRef(enfileirar);
  useEffect(() => {
    enfileirarRef.current = enfileirar;
  }, [enfileirar]);

  useEffect(() => {
    if (player === null) return;
    let pendentes: TrechoAssistido[] = [];
    let coletados: TrechoAssistido[] = [];

    const coletar = () => {
      if (troca.current !== null && player.currentSrc !== player.src) return;
      const reproduzidos = player.played;
      const atuais: TrechoAssistido[] = [];
      for (let indice = 0; indice < reproduzidos.length; indice++) {
        const inicio = reproduzidos.start(indice) + deslocamentoSegundos;
        const fim = reproduzidos.end(indice) + deslocamentoSegundos;
        let cursor = inicio;
        for (const trecho of coletados) {
          if (trecho.fimSegundos <= cursor) continue;
          if (trecho.inicioSegundos >= fim) break;
          if (trecho.inicioSegundos > cursor) {
            pendentes.push({
              inicioSegundos: cursor,
              fimSegundos: trecho.inicioSegundos,
            });
          }
          cursor = Math.max(cursor, trecho.fimSegundos);
          if (cursor >= fim) break;
        }
        if (cursor < fim)
          pendentes.push({ inicioSegundos: cursor, fimSegundos: fim });
        atuais.push({ inicioSegundos: inicio, fimSegundos: fim });
      }
      coletados = [...coletados, ...atuais];
      coletados.sort((a, b) => a.inicioSegundos - b.inicioSegundos);
      const unidos: TrechoAssistido[] = [];
      for (const trecho of coletados) {
        const anterior = unidos.at(-1);
        if (
          anterior !== undefined &&
          trecho.inicioSegundos <= anterior.fimSegundos
        ) {
          anterior.fimSegundos = Math.max(
            anterior.fimSegundos,
            trecho.fimSegundos,
          );
        } else {
          unidos.push({ ...trecho });
        }
      }
      coletados = unidos;
    };

    const enviar = () => {
      coletar();
      const trechos = pendentes;
      pendentes = [];
      const posicaoSegundos = player.currentTime + deslocamentoSegundos;
      if (trechos.length === 0) return;
      const id = `${instancia}-${sequencia.current++}`;
      enfileirarRef.current({
        id,
        blocoId: video.id,
        trechos,
        posicaoSegundos,
      });
    };

    const aoTocar = () => {
      intencao.current = !player.paused;
      if (troca.current !== null) {
        troca.current.reproduzir = !player.paused;
      }
    };
    const aoAvancar = () => {
      coletar();
      const duracao = pendentes.reduce(
        (total, trecho) => total + trecho.fimSegundos - trecho.inicioSegundos,
        0,
      );
      if (duracao >= SEGUNDOS_POR_ENVIO) enviar();
    };
    const aoBuscar = () => {
      coletar();
    };
    const aoTerminarBusca = () => {
      if (troca.current !== null) {
        if (!troca.current.restaurando) return;
        troca.current = null;
        return;
      }
      coletar();
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") enviar();
    };
    const aoPausar = () => {
      intencao.current = !player.paused;
      if (troca.current !== null) {
        troca.current.reproduzir = !player.paused;
        enviar();
        return;
      }
      enviar();
    };

    enviarAntesDaTroca.current = enviar;
    player.addEventListener("play", aoTocar);
    player.addEventListener("timeupdate", aoAvancar);
    player.addEventListener("pause", aoPausar);
    player.addEventListener("ended", enviar);
    player.addEventListener("seeking", aoBuscar);
    player.addEventListener("seeked", aoTerminarBusca);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", enviar);
    return () => {
      enviar();
      if (troca.current !== null) player.pause();
      troca.current = null;
      geracao.current++;
      enviarAntesDaTroca.current = () => {};
      player.removeEventListener("play", aoTocar);
      player.removeEventListener("timeupdate", aoAvancar);
      player.removeEventListener("pause", aoPausar);
      player.removeEventListener("ended", enviar);
      player.removeEventListener("seeking", aoBuscar);
      player.removeEventListener("seeked", aoTerminarBusca);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", enviar);
    };
  }, [player, instancia, video.id, deslocamentoSegundos, fonteVideo.situacao]);

  useEffect(() => {
    const player = elemento.current;
    if (video.url.situacao === "falhou" && fonteVideo.situacao === "disponivel")
      return;
    if (player === null || video.url.situacao === "falhou") {
      setFonteVideo(video.url);
      return;
    }
    if (player.getAttribute("src") === video.url.url) return;
    if (player.getAttribute("src") === null) {
      player.src = video.url.url;
      setFonteVideo(video.url);
      return;
    }
    const anterior = troca.current;
    enviarAntesDaTroca.current();
    const renovacao = {
      url: video.url.url,
      posicao: anterior === null ? player.currentTime : anterior.posicao,
      velocidade: anterior === null ? player.playbackRate : anterior.velocidade,
      reproduzir: anterior === null ? !player.paused : anterior.reproduzir,
      restaurando: false,
    };
    troca.current = renovacao;
    intencao.current = renovacao.reproduzir;
    const tentativa = ++geracao.current;
    setErroRetomada(null);
    player.src = renovacao.url;
    player.load();
    setFonteVideo(video.url);
    if (renovacao.reproduzir) {
      void player.play().catch((causa: unknown) => {
        if (
          geracao.current !== tentativa ||
          elemento.current !== player ||
          !intencao.current ||
          (causa instanceof DOMException &&
            causa.name === "AbortError" &&
            player.paused)
        )
          return;
        renovacao.reproduzir = false;
        intencao.current = false;
        setErroRetomada(causa instanceof Error ? causa.message : String(causa));
      });
    }
  }, [player, video.url, fonteVideo]);

  const retomar = () => {
    const player = elemento.current;
    if (player === null) return;
    const renovacao = troca.current;
    if (renovacao !== null) {
      if (player.currentSrc !== player.src) return;
      renovacao.restaurando = true;
      player.playbackRate = renovacao.velocidade;
      player.currentTime = renovacao.posicao;
      if (!player.seeking) {
        troca.current = null;
      }
      return;
    }
    if (progresso.situacao === "concluida") return;
    const posicaoLocal = progresso.posicaoSegundos - deslocamentoSegundos;
    if (posicaoLocal >= 0 && posicaoLocal < video.duracaoSegundos) {
      player.currentTime = posicaoLocal;
    }
  };

  const meta = Math.round(progresso.fracaoParaConcluir * 100);
  const leituraVideo = fonteVideo;
  const leituraLegenda = video.legendasUrl;
  return (
    <figure className="flex flex-col gap-3">
      {leituraVideo.situacao === "disponivel" ? (
        <I18nProvider locale="pt-BR">
          <VideoPlayer>
            <NeutralVideoSkin
              className={cn(
                "aspect-video w-full [--media-border-radius:var(--radius-cartao)] [--media-focus-ring-color:var(--color-dark)] [--media-font-family:var(--font-sans)]",
                temaDoPlayer[pilar],
              )}
            >
              <Video
                ref={associarPlayer}
                preload="metadata"
                playsInline
                onLoadedMetadata={retomar}
                onError={() => setErroVideo(leituraVideo.url)}
                aria-label={`Vídeo da aula: ${titulo}`}
                fallback={null}
              >
                {leituraLegenda.situacao === "disponivel" ? (
                  <track
                    kind="captions"
                    srcLang="pt-BR"
                    label="Português"
                    src={leituraLegenda.url}
                    onError={() => setErroLegenda(leituraLegenda.url)}
                  />
                ) : null}
              </Video>
            </NeutralVideoSkin>
          </VideoPlayer>
        </I18nProvider>
      ) : (
        <p role="alert">Falha ao emitir o vídeo: {leituraVideo.codigo}.</p>
      )}
      {leituraVideo.situacao === "disponivel" &&
      video.url.situacao === "falhou" ? (
        <p role="alert">Falha ao emitir o vídeo: {video.url.codigo}.</p>
      ) : null}
      <figcaption className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          {progresso.situacao === "concluida"
            ? "Você pode rever o vídeo quando quiser."
            : `Você assistiu ${porcentagem(progresso.fracaoAssistida)}. A aula é concluída automaticamente a partir de ${meta}% assistidos; trechos pulados não contam.`}
        </p>
        <p role="status" className="sr-only">
          {progresso.situacao === "concluida" ? "Aula concluída." : ""}
        </p>
        {falhasAvanco.map((falha) => (
          <div
            key={falha.id}
            role="alert"
            className="text-sm font-bold text-destructive"
          >
            <p>Não conseguimos registrar o seu avanço: {falha.mensagem}</p>
            <p>Posição: {falha.posicaoSegundos}s. Trechos:</p>
            <ul>
              {falha.trechos.map((trecho, indice) => (
                <li key={indice}>
                  {trecho.inicioSegundos}s a {trecho.fimSegundos}s
                </li>
              ))}
            </ul>
          </div>
        ))}
        {leituraVideo.situacao === "disponivel" &&
        erroVideo === leituraVideo.url ? (
          <p role="alert" className="text-sm font-bold text-destructive">
            Não foi possível carregar o vídeo.
          </p>
        ) : null}
        {erroRetomada === null ? null : (
          <p role="alert" className="text-sm font-bold text-destructive">
            Não foi possível retomar o vídeo: {erroRetomada}
          </p>
        )}
        {leituraLegenda.situacao === "falhou" ? (
          <p role="alert" className="text-sm font-bold text-destructive">
            Falha ao emitir a legenda: {leituraLegenda.codigo}.
          </p>
        ) : erroLegenda === leituraLegenda.url ? (
          <p role="alert" className="text-sm font-bold text-destructive">
            Não foi possível carregar a legenda.
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}
