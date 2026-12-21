import type {
  ContextoAutenticado,
  DesfechoTutor,
  FonteTutor,
  MensagemTutor,
  PerguntarTutor,
  TrechoRespostaTutor,
} from "@mind/contrato";
import { textoTutorSemBase } from "@mind/contrato";
import {
  Cause,
  Context,
  Data,
  Effect,
  Option,
  Queue,
  Ref,
  Stream,
} from "effect";

import { indicaCrise, textoDeCrise } from "./crise";
import { mascararFonteTutor, mascararTextoFonteTutor } from "./mascara-fontes";
import { FalhaModeloTutor, ModelosTutor } from "./modelos";
import {
  ArmazenamentoTutor,
  ConversaTutorNaoEncontrada,
  FalhaArmazenamentoTutor,
  type AgendamentoRetencaoTutor,
  type AutorizacaoIndiceTutor,
} from "./portas";

type Etapa = Extract<MensagemTutor, { tipo: "etapa" }>["fase"];
type CodigoFalha = Extract<MensagemTutor, { tipo: "falhou" }>["causa"];

export class FalhaFronteiraTutor extends Data.TaggedError(
  "FalhaFronteiraTutor",
)<{
  readonly fronteira: "privacidade" | "pacote" | "retencao" | "limite";
  readonly causa: unknown;
}> {}

class LimiteTutor extends Data.TaggedError("LimiteTutor")<{}> {}
class PrazoTutor extends Data.TaggedError("PrazoTutor")<{}> {}
class ModeloSemFonteTutor extends Data.TaggedError("ModeloSemFonteTutor")<{
  readonly causa: Error;
}> {}

type ErroPerguntaTutor =
  | FalhaFronteiraTutor
  | FalhaModeloTutor
  | FalhaArmazenamentoTutor
  | ConversaTutorNaoEncontrada
  | LimiteTutor
  | PrazoTutor
  | ModeloSemFonteTutor;

export interface Fronteiras {
  readonly mascarar: (
    contexto: ContextoAutenticado,
    texto: string,
  ) => Effect.Effect<
    { readonly texto: string; readonly houveMascara: boolean },
    FalhaFronteiraTutor
  >;
  readonly aplicarLimite: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<boolean, FalhaFronteiraTutor>;
  readonly fontesAutorizadas: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<AutorizacaoIndiceTutor, FalhaFronteiraTutor>;
  readonly retencaoMs: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<number, FalhaFronteiraTutor>;
  readonly agendarRetencao: (
    registro: AgendamentoRetencaoTutor,
  ) => Effect.Effect<void, FalhaFronteiraTutor>;
  readonly relatarFalhaPergunta: (
    fase: Etapa,
    causa: Cause.Cause<ErroPerguntaTutor>,
  ) => Effect.Effect<void>;
  readonly relatarFalhaAgendamento: (
    registro: AgendamentoRetencaoTutor,
    causa: FalhaFronteiraTutor,
  ) => Effect.Effect<void>;
}

export class FronteirasTutor extends Context.Service<
  FronteirasTutor,
  Fronteiras
>()("@mind/servidor/tutor/fronteiras") {}

type ResultadoResposta = {
  readonly desfecho: DesfechoTutor;
  readonly trechos: readonly TrechoRespostaTutor[];
};

const codificarFalha = (erro: unknown): CodigoFalha => {
  if (erro instanceof LimiteTutor) return "limite_de_uso";
  if (erro instanceof PrazoTutor) return "prazo";
  if (erro instanceof FalhaFronteiraTutor && erro.fronteira === "privacidade") {
    return "privacidade_indisponivel";
  }
  if (
    typeof erro === "object" &&
    erro !== null &&
    "_tag" in erro &&
    erro._tag === "ConversaTutorNaoEncontrada"
  ) {
    return "conversa_nao_encontrada";
  }
  return "servico_indisponivel";
};

const emitirRespostaFixa = (
  publicar: (mensagem: MensagemTutor) => Effect.Effect<boolean>,
  desfecho: "sem_base" | "crise",
  texto: string,
) =>
  Effect.gen(function* () {
    const trecho: TrechoRespostaTutor = { texto, fontes: [] };
    yield* publicar({ tipo: "trecho", trecho });
    return { desfecho, trechos: [trecho] } satisfies ResultadoResposta;
  });

const buscarECompor = (
  contexto: ContextoAutenticado,
  perguntaMascarada: string,
  aulaId: PerguntarTutor["aulaId"],
  marcar: (etapa: Etapa) => Effect.Effect<void>,
  publicar: (mensagem: MensagemTutor) => Effect.Effect<boolean>,
) =>
  Effect.gen(function* () {
    const modelos = yield* ModelosTutor;
    const fronteiras = yield* FronteirasTutor;
    const armazenamento = yield* ArmazenamentoTutor;
    yield* marcar("busca");
    const autorizadas = yield* fronteiras.fontesAutorizadas(contexto);
    if (
      Object.keys(autorizadas.versoesAulaPorId).length === 0 &&
      Object.keys(autorizadas.versoesDocumentoPorId).length === 0
    ) {
      yield* publicar({
        tipo: "etapa",
        fase: "busca",
        mensagem: "Não há fontes publicadas liberadas para você.",
      });
      return yield* emitirRespostaFixa(publicar, "sem_base", textoTutorSemBase);
    }

    yield* publicar({
      tipo: "etapa",
      fase: "busca",
      mensagem: "Procurando nas fontes liberadas para você.",
    });
    const [vetor] = yield* modelos.embeddings([perguntaMascarada]);
    if (vetor === undefined) {
      return yield* Effect.fail(
        new FalhaModeloTutor({
          operacao: "embedding",
          causa: new Error("O modelo não retornou o vetor da pergunta"),
        }),
      );
    }
    const encontradas = yield* armazenamento.buscarTrechos(
      contexto,
      autorizadas,
      vetor,
      aulaId,
    );
    if (encontradas.fontes.length === 0) {
      yield* publicar({
        tipo: "etapa",
        fase: "busca",
        mensagem: "A busca não encontrou fontes liberadas.",
      });
      return yield* emitirRespostaFixa(publicar, "sem_base", textoTutorSemBase);
    }
    const fontesMascaradas = encontradas.fontes.map(mascararFonteTutor);
    const candidatos = fontesMascaradas.map((fonte, posicao) => ({
      chave: `c${posicao}`,
      titulo: fonte.titulo,
      trecho: fonte.trecho,
    }));
    const fontes = new Map<string, FonteTutor>(
      fontesMascaradas.map((fonte, posicao) => [`c${posicao}`, fonte]),
    );
    const catalogo = new Map(
      candidatos.map((candidato) => [candidato.chave, candidato]),
    );
    yield* publicar({
      tipo: "etapa",
      fase: "busca",
      mensagem: `A busca encontrou ${candidatos.length} trechos.`,
    });
    yield* marcar("reranqueamento");
    const ordem = yield* modelos.reordenar(perguntaMascarada, candidatos);
    const ordenados = yield* Effect.forEach(ordem, (chave) => {
      const candidato = catalogo.get(chave);
      return candidato === undefined
        ? Effect.fail(
            new ModeloSemFonteTutor({
              causa: new Error("Posição ordenada sem fonte"),
            }),
          )
        : Effect.succeed(candidato);
    });
    yield* publicar({
      tipo: "etapa",
      fase: "reranqueamento",
      mensagem: "Ordenei os trechos por relevância.",
    });
    yield* marcar("decisao");
    const decisao = yield* modelos.decidir(
      perguntaMascarada,
      encontradas.aulaAberta === null
        ? null
        : mascararTextoFonteTutor(encontradas.aulaAberta),
      ordenados,
    );
    if (decisao.foraDoEscopo || decisao.manteve.length === 0) {
      yield* publicar({
        tipo: "etapa",
        fase: "decisao",
        mensagem: "Nenhum trecho sustenta uma resposta dentro do escopo.",
      });
      return yield* emitirRespostaFixa(publicar, "sem_base", textoTutorSemBase);
    }
    const chavesMantidas = new Set(decisao.manteve);
    const mantidos = ordenados.filter(({ chave }) => chavesMantidas.has(chave));
    yield* publicar({
      tipo: "etapa",
      fase: "decisao",
      mensagem: `Fontes selecionadas: ${[...new Set(mantidos.map(({ titulo }) => titulo))].join(", ")}.`,
    });
    yield* marcar("resposta");
    const trechos: TrechoRespostaTutor[] = [];
    yield* modelos.responder(perguntaMascarada, mantidos, decisao.lgpd).pipe(
      Stream.runForEach((item) =>
        Effect.gen(function* () {
          const citadas = yield* Effect.forEach(
            [...new Set(item.fontes)],
            (chave) => {
              const fonte = fontes.get(chave);
              if (fonte === undefined || !chavesMantidas.has(chave)) {
                return Effect.fail(
                  new ModeloSemFonteTutor({
                    causa: new Error(
                      "O modelo tentou citar uma fonte não mantida",
                    ),
                  }),
                );
              }
              return Effect.succeed(fonte);
            },
          );
          const texto = yield* fronteiras.mascarar(contexto, item.texto);
          const trecho: TrechoRespostaTutor = {
            texto: texto.texto,
            fontes: citadas,
          };
          yield* publicar({ tipo: "trecho", trecho });
          trechos.push(trecho);
        }),
      ),
    );
    if (trechos.length === 0) {
      return yield* Effect.fail(
        new ModeloSemFonteTutor({
          causa: new Error("A resposta terminou sem parágrafos citados"),
        }),
      );
    }
    return { desfecho: "resposta", trechos } satisfies ResultadoResposta;
  });

// A fila do Effect só conecta a fibra ao consumidor desta pergunta.
// Não é persistente nem compartilhada; cancelar o stream cancela a fibra.
export const perguntarTutor = (
  contexto: ContextoAutenticado,
  entrada: PerguntarTutor,
) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const fronteiras = yield* FronteirasTutor;
      const armazenamento = yield* ArmazenamentoTutor;
      const fila = yield* Queue.bounded<MensagemTutor, Cause.Done>(1);
      const etapa = yield* Ref.make<Etapa>("mascara");
      const publicar = (mensagem: MensagemTutor) => Queue.offer(fila, mensagem);
      const marcar = (fase: Etapa) => Ref.set(etapa, fase);
      const executar = Effect.gen(function* () {
        const inicio = Date.now();
        const mascarada = yield* fronteiras.mascarar(contexto, entrada.texto);
        yield* publicar({
          tipo: "etapa",
          fase: "mascara",
          mensagem: mascarada.houveMascara
            ? "Protegi dados pessoais antes de enviar ao tutor."
            : "Concluí a verificação de dados pessoais.",
        });
        yield* marcar("crise");
        const crise = indicaCrise(mascarada.texto);
        yield* publicar({
          tipo: "etapa",
          fase: "crise",
          mensagem: crise
            ? "Preparei uma orientação para pedir ajuda agora."
            : "Verificação de segurança concluída.",
        });
        let resposta: ResultadoResposta;
        if (crise) {
          resposta = yield* emitirRespostaFixa(publicar, "crise", textoDeCrise);
        } else {
          yield* marcar("limite");
          const permitida = yield* fronteiras.aplicarLimite(contexto);
          yield* publicar({
            tipo: "etapa",
            fase: "limite",
            mensagem: "Limite de uso verificado.",
          });
          yield* publicar({
            tipo: "uso",
            medicao: { situacao: "indisponivel" },
          });
          if (!permitida) return yield* Effect.fail(new LimiteTutor());
          resposta = yield* buscarECompor(
            contexto,
            mascarada.texto,
            entrada.aulaId,
            marcar,
            publicar,
          );
        }
        yield* marcar("gravacao");
        const retencao =
          entrada.conversaId === null
            ? {
                tipo: "nova" as const,
                retencaoMs: yield* fronteiras.retencaoMs(contexto),
                agendar: fronteiras.agendarRetencao,
              }
            : { tipo: "existente" as const, conversaId: entrada.conversaId };
        const gravada = yield* armazenamento.gravarResposta(
          contexto,
          {
            ...resposta,
            pergunta: mascarada.texto,
            latenciaMs: Date.now() - inicio,
          },
          retencao,
        );
        if (gravada.agenda.situacao === "falhou") {
          yield* fronteiras.relatarFalhaAgendamento(
            gravada.agenda.registro,
            gravada.agenda.causa,
          );
        }
        yield* publicar({
          tipo: "concluida",
          conversaId: gravada.conversaId,
          respostaId: gravada.respostaId,
          desfecho: resposta.desfecho,
        });
      }).pipe(
        Effect.timeoutOrElse({
          duration: "100 seconds",
          orElse: () => Effect.fail(new PrazoTutor()),
        }),
        Effect.catchCause((causa) =>
          Effect.gen(function* () {
            if (Cause.hasInterruptsOnly(causa)) return;
            const erro = Cause.findErrorOption(causa);
            const fase = yield* Ref.get(etapa);
            yield* fronteiras.relatarFalhaPergunta(fase, causa);
            yield* publicar({
              tipo: "falhou",
              fase,
              causa: Option.isSome(erro)
                ? codificarFalha(erro.value)
                : "servico_indisponivel",
            });
          }),
        ),
        Effect.ensuring(Queue.end(fila)),
      );
      yield* Effect.forkScoped(executar);
      return Stream.fromQueue(fila);
    }),
  );
