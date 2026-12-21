import {
  textoWebVtt,
  type ClienteContrato,
  type AulaId,
  type ArquivoMidiaId,
  type ContextoInicialServico,
  type DocumentoApoioId,
  type EventoDominio,
  type FalhaIndexacaoTutorMock,
  type FonteTutor,
  type FontesPublicadas,
  type NoTexto,
  type PublicacaoAtualAulaParaIndice,
  type PublicacaoAtualDocumentoParaIndice,
  type VersaoAulaPublicadaRef,
} from "@mind/contrato";
import { Data, Effect, Result, Semaphore } from "effect";

import {
  fontesDosDocumentosTutorMock,
  mascararFonteTutorMock,
} from "./tutor-fontes";

export type EventoIndexacaoTutorMock = Extract<
  EventoDominio,
  { tipo: "aula.publicada" | "documento_apoio.publicado" }
>;

export class FalhaLeituraAulaTutorMock extends Data.TaggedError(
  "FalhaLeituraAulaTutorMock",
)<
  Omit<
    Extract<FalhaIndexacaoTutorMock, { _tag: "FalhaLeituraAulaTutorMock" }>,
    "_tag"
  >
> {}

export class FalhaLeituraDocumentoTutorMock extends Data.TaggedError(
  "FalhaLeituraDocumentoTutorMock",
)<
  Omit<
    Extract<
      FalhaIndexacaoTutorMock,
      { _tag: "FalhaLeituraDocumentoTutorMock" }
    >,
    "_tag"
  >
> {}

export class TranscricaoTutorMockIndisponivel extends Data.TaggedError(
  "TranscricaoTutorMockIndisponivel",
)<
  Omit<
    Extract<
      FalhaIndexacaoTutorMock,
      { _tag: "TranscricaoTutorMockIndisponivel" }
    >,
    "_tag"
  >
> {}

export class PublicacaoTutorMockAlterada extends Data.TaggedError(
  "PublicacaoTutorMockAlterada",
)<
  Omit<
    Extract<FalhaIndexacaoTutorMock, { _tag: "PublicacaoTutorMockAlterada" }>,
    "_tag"
  >
> {}

export class IndiceTutorMockIndisponivel extends Data.TaggedError(
  "IndiceTutorMockIndisponivel",
)<{ readonly quantidadePublicacoes: number }> {}

export interface LeitorIndexacaoTutorMock {
  readonly lerLegenda: (
    entrada: Parameters<ClienteContrato["midiaTutorServico"]["lerLegenda"]>[0],
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) => Promise<{ webvtt: string }>;
  readonly lerAulaAtual: (
    evento: Extract<EventoIndexacaoTutorMock, { tipo: "aula.publicada" }>,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) => Effect.Effect<PublicacaoAtualAulaParaIndice, FalhaLeituraAulaTutorMock>;
  readonly lerDocumentoAtual: (
    evento: Extract<
      EventoIndexacaoTutorMock,
      { tipo: "documento_apoio.publicado" }
    >,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) => Effect.Effect<
    PublicacaoAtualDocumentoParaIndice,
    FalhaLeituraDocumentoTutorMock
  >;
}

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
      ? {
          situacao: "indisponivel" as const,
          falha: new TranscricaoTutorMockIndisponivel({
            aulaId: aula.id,
            versaoId,
          }),
        }
      : { situacao: "nao_necessaria" as const },
  };
};

const extrairDocumento = ({
  documento,
  versaoId,
}: PublicacaoAtualDocumentoParaIndice) => ({
  versaoId,
  fontes: fontesDosDocumentosTutorMock([documento]).map(mascararFonteTutorMock),
});

export const criarIndiceTutorMock = (
  leitor: LeitorIndexacaoTutorMock,
  publicacoesIniciais: {
    readonly aulas: readonly PublicacaoAtualAulaParaIndice[];
    readonly documentos: readonly PublicacaoAtualDocumentoParaIndice[];
  },
  legendasIniciais: ReadonlyMap<ArquivoMidiaId, string | Error>,
) => {
  const aulas = new Map<
    AulaId,
    Omit<ReturnType<typeof extrairAula>, "transcricao"> & {
      transcricoes: Map<string, FonteTutor[]>;
      transcricao:
        | ReturnType<typeof extrairAula>["transcricao"]
        | { situacao: "indexada" };
    }
  >();
  const documentos = new Map<
    DocumentoApoioId,
    ReturnType<typeof extrairDocumento>
  >();
  const exclusoes = new Map<string, Semaphore.Semaphore>();
  const falhasTranscricaoInicial: TranscricaoTutorMockIndisponivel[] = [];
  const diagnosticosTranscricaoInicial: {
    aulaId: PublicacaoAtualAulaParaIndice["aula"]["id"];
    versaoId: PublicacaoAtualAulaParaIndice["versaoId"];
    blocoId: PublicacaoAtualAulaParaIndice["aula"]["blocos"][number]["id"];
    etapa: "legenda_ausente" | "leitura_legenda" | "decodificacao_legenda";
  }[] = [];

  for (const publicacao of publicacoesIniciais.aulas) {
    const inicial = extrairAula(publicacao);
    const transcricoes = new Map<string, FonteTutor[]>();
    const falhas: { blocoId: string; causa: ErrorOptions["cause"] }[] = [];
    let temVideo = false;
    for (const bloco of publicacao.aula.blocos) {
      if (bloco.tipo !== "video") continue;
      temVideo = true;
      type FalhaLegenda = {
        readonly etapa: (typeof diagnosticosTranscricaoInicial)[number]["etapa"];
        readonly causa: ErrorOptions["cause"];
      };
      const leitura = Effect.runSync(
        Effect.result(
          Effect.gen(function* () {
            const webvtt = legendasIniciais.get(bloco.legendaId);
            if (webvtt instanceof Error)
              return yield* Effect.fail<FalhaLegenda>({
                etapa: "leitura_legenda",
                causa: webvtt,
              });
            if (webvtt === undefined)
              return yield* Effect.fail<FalhaLegenda>({
                etapa: "legenda_ausente",
                causa: new Error(`Legenda indisponível: ${bloco.legendaId}`),
              });
            return yield* Effect.try({
              try: () =>
                textoWebVtt(webvtt)
                  .map((trecho): FonteTutor => ({
                    tipo: "aula",
                    aulaId: publicacao.aula.id,
                    titulo: publicacao.aula.titulo,
                    href: `/aulas/${encodeURIComponent(publicacao.aula.id)}#${encodeURIComponent(bloco.id)}`,
                    trecho,
                  }))
                  .map(mascararFonteTutorMock),
              catch: (causa): FalhaLegenda => ({
                etapa: "decodificacao_legenda",
                causa,
              }),
            });
          }),
        ),
      );
      if (Result.isSuccess(leitura)) {
        transcricoes.set(bloco.id, leitura.success);
      } else {
        falhas.push({ blocoId: bloco.id, causa: leitura.failure.causa });
        diagnosticosTranscricaoInicial.push({
          aulaId: publicacao.aula.id,
          versaoId: publicacao.versaoId,
          blocoId: bloco.id,
          etapa: leitura.failure.etapa,
        });
      }
    }
    const transcricao =
      falhas.length > 0
        ? {
            situacao: "indisponivel" as const,
            falha: Object.assign(
              new TranscricaoTutorMockIndisponivel({
                aulaId: publicacao.aula.id,
                versaoId: publicacao.versaoId,
              }),
              { causa: falhas },
            ),
          }
        : temVideo
          ? { situacao: "indexada" as const }
          : { situacao: "nao_necessaria" as const };
    const indice = {
      ...inicial,
      fontes: [
        ...inicial.fontes.map(mascararFonteTutorMock),
        ...Array.from(transcricoes.values()).flat(),
      ],
      transcricoes,
      transcricao,
    };
    aulas.set(publicacao.aula.id, indice);
    if (indice.transcricao.situacao === "indisponivel") {
      falhasTranscricaoInicial.push(indice.transcricao.falha);
    }
  }
  for (const publicacao of publicacoesIniciais.documentos) {
    documentos.set(publicacao.documento.id, extrairDocumento(publicacao));
  }

  const indexar = (
    evento: EventoIndexacaoTutorMock,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) =>
    Effect.suspend(() => {
      const chave =
        evento.tipo === "aula.publicada"
          ? JSON.stringify(["aula", evento.payload.aulaId])
          : JSON.stringify(["documento", evento.payload.documentoId]);
      let exclusao = exclusoes.get(chave);
      if (exclusao === undefined) {
        exclusao = Semaphore.makeUnsafe(1);
        exclusoes.set(chave, exclusao);
      }
      return exclusao.withPermit(
        Effect.gen(function* () {
          if (signal.aborted) return yield* Effect.interrupt;
          if (evento.tipo === "aula.publicada") {
            const publicacao = yield* leitor.lerAulaAtual(
              evento,
              contexto,
              signal,
            );
            const anterior = aulas.get(evento.payload.aulaId);
            if (
              anterior !== undefined &&
              anterior.versaoId === publicacao.versaoId &&
              anterior.cursoId === publicacao.cursoId &&
              anterior.transcricao.situacao !== "indisponivel"
            ) {
              return {
                tipo: "aula" as const,
                transcricao: anterior.transcricao,
              };
            }
            const indiceInicial = extrairAula(publicacao);
            const transcricoes =
              anterior !== undefined &&
              anterior.versaoId === publicacao.versaoId &&
              anterior.cursoId === publicacao.cursoId
                ? new Map(anterior.transcricoes)
                : new Map<string, FonteTutor[]>();
            const falhas: { blocoId: string; causa: ErrorOptions["cause"] }[] =
              [];
            let temVideo = false;
            for (const bloco of publicacao.aula.blocos) {
              if (bloco.tipo !== "video") continue;
              temVideo = true;
              if (transcricoes.has(bloco.id)) continue;
              const leitura = yield* Effect.tryPromise({
                try: () =>
                  leitor.lerLegenda(
                    { blocoId: bloco.id, versaoId: publicacao.versaoId },
                    contexto,
                    signal,
                  ),
                catch: (causa) => causa,
              }).pipe(
                Effect.flatMap(({ webvtt }) =>
                  Effect.try({
                    try: () => textoWebVtt(webvtt),
                    catch: (causa) => causa,
                  }),
                ),
                Effect.match({
                  onFailure: (causa) => ({ tipo: "falha" as const, causa }),
                  onSuccess: (trechos) => ({
                    tipo: "sucesso" as const,
                    trechos,
                  }),
                }),
              );
              if (leitura.tipo === "falha") {
                falhas.push({ blocoId: bloco.id, causa: leitura.causa });
                continue;
              }
              transcricoes.set(
                bloco.id,
                leitura.trechos
                  .map((trecho): FonteTutor => ({
                    tipo: "aula",
                    aulaId: publicacao.aula.id,
                    titulo: publicacao.aula.titulo,
                    href: `/aulas/${encodeURIComponent(publicacao.aula.id)}#${encodeURIComponent(bloco.id)}`,
                    trecho,
                  }))
                  .map(mascararFonteTutorMock),
              );
            }
            const transcricao =
              falhas.length > 0
                ? {
                    situacao: "indisponivel" as const,
                    falha: Object.assign(
                      new TranscricaoTutorMockIndisponivel({
                        aulaId: publicacao.aula.id,
                        versaoId: publicacao.versaoId,
                      }),
                      { causa: falhas },
                    ),
                  }
                : temVideo
                  ? { situacao: "indexada" as const }
                  : { situacao: "nao_necessaria" as const };
            const coberturaCompleta = publicacao.aula.blocos.every(
              (bloco) => bloco.tipo !== "video" || transcricoes.has(bloco.id),
            );
            const indice = {
              ...indiceInicial,
              fontes: [
                ...indiceInicial.fontes.map(mascararFonteTutorMock),
                ...Array.from(transcricoes.values()).flat(),
              ],
              transcricoes,
              transcricao:
                coberturaCompleta && temVideo
                  ? { situacao: "indexada" as const }
                  : transcricao,
            };
            const atual = yield* leitor.lerAulaAtual(evento, contexto, signal);
            if (atual.versaoId !== publicacao.versaoId) {
              return yield* Effect.fail(
                new PublicacaoTutorMockAlterada({
                  eventoId: evento.id,
                  versaoLidaId: publicacao.versaoId,
                  versaoAtualId: atual.versaoId,
                }),
              );
            }
            if (signal.aborted) return yield* Effect.interrupt;
            aulas.set(evento.payload.aulaId, indice);
            return { tipo: "aula" as const, transcricao };
          }
          const publicacao = yield* leitor.lerDocumentoAtual(
            evento,
            contexto,
            signal,
          );
          const anterior = documentos.get(evento.payload.documentoId);
          if (
            anterior !== undefined &&
            anterior.versaoId === publicacao.versaoId
          ) {
            return { tipo: "documento" as const };
          }
          const indice = extrairDocumento(publicacao);
          const atual = yield* leitor.lerDocumentoAtual(
            evento,
            contexto,
            signal,
          );
          if (atual.versaoId !== publicacao.versaoId) {
            return yield* Effect.fail(
              new PublicacaoTutorMockAlterada({
                eventoId: evento.id,
                versaoLidaId: publicacao.versaoId,
                versaoAtualId: atual.versaoId,
              }),
            );
          }
          if (signal.aborted) return yield* Effect.interrupt;
          documentos.set(evento.payload.documentoId, indice);
          return { tipo: "documento" as const };
        }),
      );
    });

  const consumir = (
    evento: EventoIndexacaoTutorMock,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) =>
    indexar(evento, contexto, signal).pipe(
      Effect.flatMap((resultado) => {
        if (
          resultado.tipo === "aula" &&
          resultado.transcricao.situacao === "indisponivel"
        ) {
          return Effect.fail(resultado.transcricao.falha);
        }
        return Effect.void;
      }),
    );

  const buscarFontes = (autorizadas: FontesPublicadas) =>
    Effect.gen(function* () {
      let indicesDisponiveis = 0;
      const indisponiveis: {
        tipo: "aula" | "documento";
        id: string;
        versaoId: string;
        versaoIndexadaId: string | null;
        cursoId: string | null;
        cursoIndexadoId: string | null;
      }[] = [];
      const fontesAula = autorizadas.aulas.flatMap(
        ({ aulaId, versaoId, cursoId }) => {
          const indice = aulas.get(aulaId);
          if (
            indice === undefined ||
            indice.versaoId !== versaoId ||
            indice.cursoId !== cursoId ||
            (indice.transcricao.situacao === "indisponivel" &&
              indice.fontes.length === 0)
          ) {
            indisponiveis.push({
              tipo: "aula",
              id: aulaId,
              versaoId,
              versaoIndexadaId: indice === undefined ? null : indice.versaoId,
              cursoId,
              cursoIndexadoId: indice === undefined ? null : indice.cursoId,
            });
            return [];
          }
          indicesDisponiveis++;
          return indice.fontes;
        },
      );
      const fontesDocumento = autorizadas.documentos.flatMap(
        ({ documentoId, versaoId }) => {
          const indice = documentos.get(documentoId);
          if (indice === undefined || indice.versaoId !== versaoId) {
            indisponiveis.push({
              tipo: "documento",
              id: documentoId,
              versaoId,
              versaoIndexadaId: indice === undefined ? null : indice.versaoId,
              cursoId: null,
              cursoIndexadoId: null,
            });
            return [];
          }
          indicesDisponiveis++;
          return indice.fontes;
        },
      );
      if (indisponiveis.length > 0) {
        console.error({
          evento: "indice_tutor_mock_indisponivel",
          quantidadePublicacoes: indisponiveis.length,
          quantidadeDisponiveis: indicesDisponiveis,
        });
      }
      if (indisponiveis.length > 0 && indicesDisponiveis === 0) {
        return yield* Effect.fail(
          new IndiceTutorMockIndisponivel({
            quantidadePublicacoes: indisponiveis.length,
          }),
        );
      }
      return [...fontesAula, ...fontesDocumento];
    });

  const situacaoIndexacaoAula = ({
    aulaId,
    versaoId,
  }: VersaoAulaPublicadaRef) => {
    const indice = aulas.get(aulaId);
    return {
      situacao:
        indice !== undefined &&
        indice.versaoId === versaoId &&
        indice.transcricao.situacao !== "indisponivel"
          ? ("indexada" as const)
          : ("nao_confirmada" as const),
    };
  };

  return {
    consumir,
    buscarFontes,
    situacaoIndexacaoAula,
    falhasTranscricaoInicial,
    diagnosticosTranscricaoInicial,
  };
};
