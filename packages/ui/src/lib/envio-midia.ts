import { safe } from "@orpc/client";

import type {
  ArquivoMidiaId,
  ClienteContrato,
  PedirUrlUploadSaida,
  TipoMidia,
} from "@mind/contrato";

import { executar, type Resultado } from "@/lib/chamada";
import { comPrazo } from "@/lib/prazo";

export type EnviarUpload = (
  pedido: PedirUrlUploadSaida,
  arquivo: Blob,
  signal: AbortSignal,
) => Promise<Response>;

/** O envio do arquivo direto ao armazenamento pode ser longo; tem prazo. */
const prazoEnvioMs = 30 * 60_000;
const prazoLeituraMs = 30_000;

/**
 * A duração de um vídeo lida pelo próprio navegador, antes de enviar. Devolve
 * um valor: a falha diz o motivo, sem rejeitar.
 */
export const lerDuracaoDoVideo = (arquivo: File) =>
  new Promise<Resultado<number>>((resolver) => {
    const url = URL.createObjectURL(arquivo);
    const video = document.createElement("video");
    const encerrar = (resultado: Resultado<number>) => {
      clearTimeout(prazo);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolver(resultado);
    };
    const prazo = setTimeout(
      () =>
        encerrar({
          ok: false,
          codigo: "FALHA",
          mensagem: "o navegador não leu a duração do vídeo em 30 segundos",
        }),
      prazoLeituraMs,
    );
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const segundos = Math.round(video.duration);
      if (!Number.isFinite(segundos) || segundos <= 0) {
        encerrar({
          ok: false,
          codigo: "FALHA",
          mensagem: "o arquivo não informa a duração do vídeo",
        });
        return;
      }
      encerrar({ ok: true, valor: segundos });
    };
    video.onerror = () =>
      encerrar({
        ok: false,
        codigo: "FALHA",
        mensagem: "o navegador não conseguiu abrir este vídeo",
      });
    video.src = url;
  });

const ehLegenda = (arquivo: File) =>
  arquivo.type === "text/vtt" || arquivo.name.toLowerCase().endsWith(".vtt");

/**
 * Envia um arquivo do catálogo: reserva o envio, manda o arquivo direto ao
 * armazenamento e confirma. Cada passo que falha devolve a causa.
 */
export const enviarMidiaDoCatalogo = async ({
  cliente,
  enviarUpload,
  arquivo,
  tipo,
  duracaoSegundos,
}: {
  cliente: ClienteContrato;
  enviarUpload: EnviarUpload;
  arquivo: File;
  tipo: TipoMidia;
  duracaoSegundos: number | null;
}): Promise<Resultado<ArquivoMidiaId>> => {
  const contentType =
    tipo === "transcricao" && ehLegenda(arquivo) ? "text/vtt" : arquivo.type;
  if (contentType === "")
    return {
      ok: false,
      codigo: "FALHA",
      mensagem:
        "o navegador não reconheceu o tipo do arquivo. Escolha um arquivo com extensão conhecida",
    };
  const reserva = await executar((signal) =>
    cliente.midia.pedirUrlUpload(
      { nomeArquivo: arquivo.name, escopo: "catalogo", contentType },
      { signal },
    ),
  );
  if (!reserva.ok) return reserva;
  const [erroEnvio, resposta] = await safe(
    comPrazo(
      prazoEnvioMs,
      "o navegador parou de esperar o envio depois de 30 minutos",
      (signal) => enviarUpload(reserva.valor, arquivo, signal),
    ),
  );
  if (erroEnvio !== null)
    return {
      ok: false,
      codigo: "FALHA",
      mensagem:
        erroEnvio instanceof Error ? erroEnvio.message : String(erroEnvio),
    };
  if (!resposta.ok)
    return {
      ok: false,
      codigo: "FALHA",
      mensagem: `o armazenamento recusou o arquivo (HTTP ${resposta.status})`,
    };
  const registro = await executar((signal) =>
    cliente.midia.confirmarUpload(
      {
        arquivoId: reserva.valor.arquivoId,
        nomeArquivo: arquivo.name,
        escopo: "catalogo",
        tipo,
        tamanhoBytes: arquivo.size,
        duracaoSegundos,
      },
      { signal },
    ),
  );
  if (!registro.ok) return registro;
  return { ok: true, valor: registro.valor.id };
};
