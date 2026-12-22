import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { SaidaVideo } from "@/lib/progresso-video";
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
  ultimoVideo,
  progresso,
  falhasAvanco,
  enfileirar,
}: {
  titulo: string;
  pilar: Pilar;
  video: BlocoVideo;
  deslocamentoSegundos: number;
  ultimoVideo: boolean;
  progresso: ProgressoVideo;
  falhasAvanco: readonly FalhaAvancoVideo[];
  enfileirar: (
    dados: Omit<FalhaAvancoVideo, "mensagem">,
    trechosPreparados: Promise<readonly TrechoAssistido[]>,
  ) => Promise<boolean>;
}) {
  const saida = useContext(SaidaVideo);
  if (saida === null) throw new Error("Player fora da estrutura do aluno");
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
  const retomando = useRef(false);
  const interagiu = useRef(false);
  const interrompida = useRef<{
    posicao: number;
    velocidade: number;
  } | null>(null);
  const enviarAntesDaTroca = useRef<() => void>(() => {});
  const enfileirarRef = useRef(enfileirar);
  useEffect(() => {
    enfileirarRef.current = enfileirar;
  }, [enfileirar]);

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

  useEffect(() => {
    if (player === null) return;
    let pendentes: TrechoAssistido[] = [];
    let inicioReproducao: number | null = null;
    let confirmados: TrechoAssistido[] = [];
    let reproduzidosAnteriores: TrechoAssistido[] = [];
    const envios = new Map<string, Promise<boolean>>();

    const removerCobertura = (
      trecho: TrechoAssistido,
      cobertura: readonly TrechoAssistido[],
    ) => {
      let partes = [trecho];
      for (const coberto of cobertura) {
        partes = partes.flatMap((parte) => {
          if (
            coberto.fimSegundos <= parte.inicioSegundos ||
            coberto.inicioSegundos >= parte.fimSegundos
          )
            return [parte];
          const restantes: TrechoAssistido[] = [];
          if (parte.inicioSegundos < coberto.inicioSegundos)
            restantes.push({
              inicioSegundos: parte.inicioSegundos,
              fimSegundos: coberto.inicioSegundos,
            });
          if (coberto.fimSegundos < parte.fimSegundos)
            restantes.push({
              inicioSegundos: coberto.fimSegundos,
              fimSegundos: parte.fimSegundos,
            });
          return restantes;
        });
      }
      return partes;
    };

    const reproduzidos = () => {
      const faixas = player.played;
      const trechos: TrechoAssistido[] = [];
      for (let indice = 0; indice < faixas.length; indice++)
        trechos.push({
          inicioSegundos: faixas.start(indice) + deslocamentoSegundos,
          fimSegundos: faixas.end(indice) + deslocamentoSegundos,
        });
      return trechos;
    };

    const acrescentar = (trecho: TrechoAssistido) => {
      const cobertura = [...confirmados, ...pendentes];
      pendentes.push(...removerCobertura(trecho, cobertura));
    };

    const coletar = () => {
      if (troca.current !== null && player.currentSrc !== player.src) return;
      if (inicioReproducao === null || player.seeking) return;
      const atuais = reproduzidos();
      for (const trecho of atuais) {
        const inicio = Math.max(
          trecho.inicioSegundos,
          inicioReproducao + deslocamentoSegundos,
        );
        const fim = Math.min(
          trecho.fimSegundos,
          player.currentTime + deslocamentoSegundos,
        );
        if (inicio < fim)
          acrescentar({ inicioSegundos: inicio, fimSegundos: fim });
      }
      reproduzidosAnteriores = atuais;
      inicioReproducao = player.currentTime;
    };

    const enviarPendentes = (somentePosicao: boolean) => {
      coletar();
      const trechos = pendentes;
      pendentes = [];
      const posicaoSegundos = player.currentTime + deslocamentoSegundos;
      if (trechos.length === 0 && !somentePosicao) return;
      const id = `${instancia}-${sequencia.current++}`;
      const trechosPreparados = Promise.all(envios.values()).then(() =>
        trechos.flatMap((trecho) => removerCobertura(trecho, confirmados)),
      );
      const envio = enfileirarRef
        .current(
          { id, blocoId: video.id, trechos, posicaoSegundos },
          trechosPreparados,
        )
        .then((confirmado) => {
          envios.delete(id);
          if (confirmado) {
            return trechosPreparados.then((preparados) => {
              const ordenados = [...confirmados, ...preparados].sort(
                (a, b) => a.inicioSegundos - b.inicioSegundos,
              );
              confirmados = [];
              for (const trecho of ordenados) {
                const anterior = confirmados.at(-1);
                if (
                  anterior !== undefined &&
                  trecho.inicioSegundos <= anterior.fimSegundos
                )
                  anterior.fimSegundos = Math.max(
                    anterior.fimSegundos,
                    trecho.fimSegundos,
                  );
                else confirmados.push({ ...trecho });
              }
              return true;
            });
          }
          return false;
        });
      envios.set(id, saida.acompanhar(envio));
    };

    const enviar = (somentePosicao = false) => {
      if (!saida.saindo()) enviarPendentes(somentePosicao);
    };

    const aoTocar = () => {
      if (saida.saindo()) {
        player.pause();
        return;
      }
      intencao.current = !player.paused;
      if (troca.current === null) interagiu.current = true;
      inicioReproducao = player.currentTime;
      reproduzidosAnteriores = reproduzidos();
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
      if (!retomando.current && troca.current === null)
        interagiu.current = true;
      if (inicioReproducao !== null && troca.current === null) {
        for (const trecho of reproduzidos()) {
          for (const novo of removerCobertura(trecho, reproduzidosAnteriores)) {
            const inicio = Math.max(
              novo.inicioSegundos,
              inicioReproducao + deslocamentoSegundos,
            );
            if (inicio < novo.fimSegundos)
              acrescentar({
                inicioSegundos: inicio,
                fimSegundos: novo.fimSegundos,
              });
          }
        }
      }
      inicioReproducao = null;
    };
    const aoTerminarBusca = () => {
      reproduzidosAnteriores = reproduzidos();
      if (retomando.current) {
        retomando.current = false;
        inicioReproducao = player.paused ? null : player.currentTime;
        return;
      }
      if (troca.current !== null) {
        if (!troca.current.restaurando) return;
        troca.current = null;
        inicioReproducao = player.paused ? null : player.currentTime;
        return;
      }
      inicioReproducao = player.paused ? null : player.currentTime;
      enviar(true);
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
      inicioReproducao = null;
    };

    enviarAntesDaTroca.current = enviar;
    const desassociar = saida.associar(() => {
      player.pause();
      enviarPendentes(false);
      inicioReproducao = null;
    });
    player.addEventListener("play", aoTocar);
    player.addEventListener("timeupdate", aoAvancar);
    player.addEventListener("pause", aoPausar);
    const aoTerminar = () => enviar();
    player.addEventListener("ended", aoTerminar);
    player.addEventListener("seeking", aoBuscar);
    player.addEventListener("seeked", aoTerminarBusca);
    document.addEventListener("visibilitychange", aoEsconder);
    const aoSair = () => enviar();
    window.addEventListener("pagehide", aoSair);
    return () => {
      desassociar();
      enviar();
      if (troca.current !== null) player.pause();
      troca.current = null;
      geracao.current++;
      enviarAntesDaTroca.current = () => {};
      player.removeEventListener("play", aoTocar);
      player.removeEventListener("timeupdate", aoAvancar);
      player.removeEventListener("pause", aoPausar);
      player.removeEventListener("ended", aoTerminar);
      player.removeEventListener("seeking", aoBuscar);
      player.removeEventListener("seeked", aoTerminarBusca);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", aoSair);
    };
  }, [
    player,
    instancia,
    video.id,
    deslocamentoSegundos,
    fonteVideo.situacao,
    saida,
  ]);

  useLayoutEffect(() => {
    const player = elemento.current;
    if (video.url.situacao === "falhou") {
      if (player !== null && fonteVideo.situacao === "disponivel") {
        enviarAntesDaTroca.current();
        const anterior = troca.current;
        interrompida.current = {
          posicao: anterior === null ? player.currentTime : anterior.posicao,
          velocidade:
            anterior === null ? player.playbackRate : anterior.velocidade,
        };
        geracao.current++;
        intencao.current = false;
        retomando.current = false;
        interagiu.current = false;
        troca.current = null;
        player.pause();
      }
      setFonteVideo(video.url);
      return;
    }
    if (player === null) {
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
    const anterior = interrompida.current;
    if (anterior !== null) {
      interrompida.current = null;
      player.playbackRate = anterior.velocidade;
      if (!interagiu.current && player.currentTime !== anterior.posicao) {
        retomando.current = true;
        player.currentTime = anterior.posicao;
      }
      return;
    }
    if (interagiu.current) return;
    if (progresso.situacao === "concluida") return;
    const posicaoLocal = progresso.posicaoSegundos - deslocamentoSegundos;
    if (
      posicaoLocal >= 0 &&
      (posicaoLocal < video.duracaoSegundos ||
        (ultimoVideo && posicaoLocal === video.duracaoSegundos)) &&
      posicaoLocal !== player.currentTime
    ) {
      retomando.current = true;
      player.currentTime = posicaoLocal;
    }
  };

  useEffect(() => {
    if (
      player === null ||
      player.readyState < HTMLMediaElement.HAVE_METADATA ||
      interagiu.current ||
      troca.current !== null ||
      interrompida.current !== null ||
      progresso.situacao === "concluida"
    )
      return;
    const posicaoLocal = progresso.posicaoSegundos - deslocamentoSegundos;
    if (
      posicaoLocal >= 0 &&
      (posicaoLocal < video.duracaoSegundos ||
        (ultimoVideo && posicaoLocal === video.duracaoSegundos)) &&
      posicaoLocal !== player.currentTime
    ) {
      retomando.current = true;
      player.currentTime = posicaoLocal;
    }
  }, [
    player,
    progresso.posicaoSegundos,
    progresso.situacao,
    deslocamentoSegundos,
    ultimoVideo,
    video.duracaoSegundos,
  ]);

  const meta = Math.round(progresso.fracaoParaConcluir * 100);
  const leituraVideo = fonteVideo;
  const leituraLegenda = video.legendasUrl;
  return (
    <figure className="flex flex-col gap-3">
      {leituraVideo.situacao === "disponivel" ? (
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
                  ref={associarPlayer}
                  preload="metadata"
                  playsInline
                  onLoadedMetadata={retomar}
                  onPlay={() => {
                    if (troca.current === null) interagiu.current = true;
                  }}
                  onSeeking={() => {
                    if (!retomando.current && troca.current === null)
                      interagiu.current = true;
                  }}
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
          {erroVideo === leituraVideo.url ? (
            <div
              role="alert"
              className="superficie-escura absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 rounded-cartao bg-dark p-6 text-center text-light"
            >
              <p className="font-bold">Não foi possível carregar o vídeo.</p>
            </div>
          ) : null}
        </div>
      ) : (
        <p role="alert">Falha ao emitir o vídeo: {leituraVideo.codigo}.</p>
      )}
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
