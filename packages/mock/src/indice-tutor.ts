import type {
  AulaId,
  DocumentoApoioId,
  EventoDominio,
  FonteTutor,
  FontesPublicadas,
  NoTexto,
  PublicacaoAtualAulaParaIndice,
  PublicacaoAtualDocumentoParaIndice,
  VersaoAulaPublicadaRef,
} from "@mind/contrato";

import { fontesDosDocumentosTutorMock } from "./tutor-fontes";

export type EventoIndexacaoTutorMock = Extract<
  EventoDominio,
  { tipo: "aula.publicada" | "documento_apoio.publicado" }
>;

export interface LeitorIndexacaoTutorMock {
  readonly lerAulaAtual: (
    evento: Extract<EventoIndexacaoTutorMock, { tipo: "aula.publicada" }>,
    signal: AbortSignal,
  ) => Promise<PublicacaoAtualAulaParaIndice>;
  readonly lerDocumentoAtual: (
    evento: Extract<
      EventoIndexacaoTutorMock,
      { tipo: "documento_apoio.publicado" }
    >,
    signal: AbortSignal,
  ) => Promise<PublicacaoAtualDocumentoParaIndice>;
}

export class TranscricaoTutorMockIndisponivel extends Error {}
export class TentativaTutorMockSubstituida extends Error {}

const linhas = (no: NoTexto) =>
  (no.tipo === "lista" ? no.itens : [no.trechos]).map((linha) =>
    linha.map(({ texto }) => texto).join(""),
  );

const extrairAula = ({
  aula,
  cursoId,
  versaoId,
}: PublicacaoAtualAulaParaIndice) => {
  const fontes = aula.blocos.flatMap((bloco): FonteTutor[] => {
    const fonte = (trecho: string): FonteTutor => ({
      tipo: "aula",
      aulaId: aula.id,
      titulo: aula.titulo,
      href: `/aulas/${encodeURIComponent(aula.id)}#${encodeURIComponent(bloco.id)}`,
      trecho,
    });
    switch (bloco.tipo) {
      case "texto":
      case "aplique":
        return bloco.conteudo
          .flatMap(linhas)
          .filter((texto) => texto.trim().length > 0)
          .map(fonte);
      case "citacao":
        return [fonte(bloco.texto)];
      case "imagem":
        return bloco.legenda === null ? [] : [fonte(bloco.legenda)];
      case "video":
      case "material":
      case "reflita":
        return [];
    }
  });
  return {
    versaoId,
    cursoId,
    fontes,
    transcricao: aula.blocos.some(({ tipo }) => tipo === "video")
      ? "indisponivel"
      : "nao_necessaria",
  } as const;
};

const extrairDocumento = ({
  documento,
  versaoId,
}: PublicacaoAtualDocumentoParaIndice) => ({
  versaoId,
  fontes: fontesDosDocumentosTutorMock([documento]),
});

const prepararCancelamento = (signal: AbortSignal) => {
  signal.throwIfAborted();
  let cancelar: () => void;
  const interrompida = new Promise<never>((_, rejeitar) => {
    cancelar = () => rejeitar(signal.reason);
    signal.addEventListener("abort", cancelar, { once: true });
  });
  return {
    interrompida,
    liberar: () => signal.removeEventListener("abort", cancelar),
  };
};

export const criarIndiceTutorMock = (leitor: LeitorIndexacaoTutorMock) => {
  const aulas = new Map<AulaId, ReturnType<typeof extrairAula>>();
  const documentos = new Map<
    DocumentoApoioId,
    ReturnType<typeof extrairDocumento>
  >();
  const tentativasAula = new Map<AulaId, symbol>();
  const tentativasDocumento = new Map<DocumentoApoioId, symbol>();

  const consumir = async (
    evento: EventoIndexacaoTutorMock,
    signal: AbortSignal,
  ) => {
    signal.throwIfAborted();
    const tentativa = Symbol();
    if (evento.tipo === "aula.publicada") {
      const { aulaId } = evento.payload;
      tentativasAula.set(aulaId, tentativa);
      const cancelamento = prepararCancelamento(signal);
      try {
        const publicacao = await Promise.race([
          leitor.lerAulaAtual(evento, signal),
          cancelamento.interrompida,
        ]);
        const indice = extrairAula(publicacao);
        signal.throwIfAborted();
        if (tentativasAula.get(aulaId) !== tentativa) {
          throw new TentativaTutorMockSubstituida(
            "Uma tentativa mais recente recebeu esta aula",
          );
        }
        aulas.set(aulaId, indice);
        if (indice.transcricao === "indisponivel") {
          throw new TranscricaoTutorMockIndisponivel(
            "A transcrição publicada ainda não está disponível",
          );
        }
      } finally {
        cancelamento.liberar();
        if (tentativasAula.get(aulaId) === tentativa) {
          tentativasAula.delete(aulaId);
        }
      }
      return;
    }
    const { documentoId } = evento.payload;
    tentativasDocumento.set(documentoId, tentativa);
    const cancelamento = prepararCancelamento(signal);
    try {
      const publicacao = await Promise.race([
        leitor.lerDocumentoAtual(evento, signal),
        cancelamento.interrompida,
      ]);
      const indice = extrairDocumento(publicacao);
      signal.throwIfAborted();
      if (tentativasDocumento.get(documentoId) !== tentativa) {
        throw new TentativaTutorMockSubstituida(
          "Uma tentativa mais recente recebeu este documento",
        );
      }
      documentos.set(documentoId, indice);
    } finally {
      cancelamento.liberar();
      if (tentativasDocumento.get(documentoId) === tentativa) {
        tentativasDocumento.delete(documentoId);
      }
    }
  };

  const buscarFontes = (autorizadas: FontesPublicadas) => [
    ...autorizadas.aulas.flatMap(({ aulaId, versaoId, cursoId }) => {
      const indice = aulas.get(aulaId);
      if (
        indice === undefined ||
        indice.versaoId !== versaoId ||
        indice.cursoId !== cursoId
      ) {
        return [];
      }
      return indice.fontes;
    }),
    ...autorizadas.documentos.flatMap(({ documentoId, versaoId }) => {
      const indice = documentos.get(documentoId);
      if (indice === undefined || indice.versaoId !== versaoId) return [];
      return indice.fontes;
    }),
  ];

  const situacaoIndexacaoAula = ({
    aulaId,
    versaoId,
  }: VersaoAulaPublicadaRef) => {
    const indice = aulas.get(aulaId);
    return {
      situacao:
        indice !== undefined &&
        indice.versaoId === versaoId &&
        indice.transcricao === "nao_necessaria"
          ? "indexada"
          : "nao_confirmada",
    } as const;
  };

  return { consumir, buscarFontes, situacaoIndexacaoAula };
};
