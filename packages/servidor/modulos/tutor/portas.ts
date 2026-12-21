import type {
  AulaId,
  AvaliacaoTutor,
  ContextoAutenticado,
  ConversaTutor,
  ConversaTutorId,
  CursoId,
  DesfechoTutor,
  EventoDominioId,
  FonteTutor,
  RespostaTutorId,
  TrechoRespostaTutor,
  TutorExpiracao,
  SituacaoIndexacaoAula,
  VersaoAulaPublicadaRef,
} from "@mind/contrato";
import { Context, Data, Effect } from "effect";

import type { FalhaFronteiraTutor } from "./fluxo";

const autorizacaoPlataforma = Symbol("confirmacao de indexacao");

export const autorizarConfirmacaoIndexacaoTutor = (
  contexto: ContextoAutenticado,
) =>
  contexto.papeis.includes("plataforma")
    ? { contexto, [autorizacaoPlataforma]: true }
    : null;

export type AutorizacaoConfirmacaoIndexacaoTutor = NonNullable<
  ReturnType<typeof autorizarConfirmacaoIndexacaoTutor>
>;

export class FalhaArmazenamentoTutor extends Data.TaggedError(
  "FalhaArmazenamentoTutor",
)<{
  readonly causa: unknown;
}> {}

export class ConversaTutorNaoEncontrada extends Data.TaggedError(
  "ConversaTutorNaoEncontrada",
)<{}> {}

export class RespostaTutorNaoEncontrada extends Data.TaggedError(
  "RespostaTutorNaoEncontrada",
)<{}> {}

export interface AutorizacaoIndiceTutor {
  readonly versoesAulaPorId: Readonly<
    Record<string, readonly [versaoId: string, cursoId: CursoId]>
  >;
  readonly versoesDocumentoPorId: Readonly<Record<string, string>>;
}

export type AgendamentoRetencaoTutor = Omit<TutorExpiracao, "tipo"> & {
  readonly expiraEm: string;
};

export interface ArmazenamentoTutorPorta {
  readonly buscarCursosPorVetor: (
    contexto: ContextoAutenticado,
    autorizacao: AutorizacaoIndiceTutor,
    vetor: number[],
  ) => Effect.Effect<
    readonly { readonly cursoId: CursoId | null; readonly aulaId: string }[],
    FalhaArmazenamentoTutor
  >;
  readonly confirmarIndexacaoAula: (
    autorizacao: AutorizacaoConfirmacaoIndexacaoTutor,
    referencia: VersaoAulaPublicadaRef,
  ) => Effect.Effect<SituacaoIndexacaoAula, FalhaArmazenamentoTutor>;
  readonly buscarTrechos: (
    contexto: ContextoAutenticado,
    autorizacao: AutorizacaoIndiceTutor,
    vetor: number[],
    aulaAberta: AulaId | null,
  ) => Effect.Effect<
    {
      readonly fontes: readonly FonteTutor[];
      readonly aulaAberta: string | null;
    },
    FalhaArmazenamentoTutor
  >;
  readonly listarTrechos: (
    contexto: ContextoAutenticado,
    autorizacao: AutorizacaoIndiceTutor,
    aulaAberta: AulaId | null,
    limite: number,
  ) => Effect.Effect<
    {
      readonly fontes: readonly FonteTutor[];
      readonly aulaAberta: string | null;
    },
    FalhaArmazenamentoTutor
  >;
  readonly gravarResposta: (
    contexto: ContextoAutenticado,
    resposta: {
      readonly pergunta: string;
      readonly desfecho: DesfechoTutor;
      readonly trechos: readonly TrechoRespostaTutor[];
      readonly latenciaMs: number;
    },
    retencao:
      | { readonly tipo: "existente"; readonly conversaId: ConversaTutorId }
      | {
          readonly tipo: "nova";
          readonly retencaoMs: number;
          readonly agendar: (
            registro: AgendamentoRetencaoTutor,
          ) => Effect.Effect<void, FalhaFronteiraTutor>;
          readonly relatarFalha: (
            eventoId: EventoDominioId,
            causa: FalhaFronteiraTutor,
          ) => void;
        },
  ) => Effect.Effect<
    {
      readonly conversaId: ConversaTutorId;
      readonly respostaId: RespostaTutorId;
      readonly agenda:
        | { readonly situacao: "nao_necessaria" }
        | { readonly situacao: "agendada" }
        | {
            readonly situacao: "falhou";
            readonly eventoId: EventoDominioId;
            readonly causa: FalhaFronteiraTutor;
          };
    },
    FalhaArmazenamentoTutor | ConversaTutorNaoEncontrada | FalhaFronteiraTutor
  >;
  readonly historico: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<readonly ConversaTutor[], FalhaArmazenamentoTutor>;
  readonly avaliarResposta: (
    contexto: ContextoAutenticado,
    respostaId: RespostaTutorId,
    avaliacao: AvaliacaoTutor,
  ) => Effect.Effect<
    void,
    FalhaArmazenamentoTutor | RespostaTutorNaoEncontrada
  >;
  readonly apagarConversa: (
    contexto: ContextoAutenticado,
    conversaId: ConversaTutorId,
  ) => Effect.Effect<
    void,
    FalhaArmazenamentoTutor | ConversaTutorNaoEncontrada
  >;
}

export class ArmazenamentoTutor extends Context.Service<
  ArmazenamentoTutor,
  ArmazenamentoTutorPorta
>()("@mind/servidor/tutor/armazenamento") {}
