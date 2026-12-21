import type {
  ContextoAutenticado,
  DesfechoTutor,
  FonteTutor,
  MensagemTutor,
  PerguntarTutor,
  TrechoRespostaTutor,
  TurnoTutor,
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

import { textoDeCrise } from "./crise";
import { mascararFonteTutor, mascararTextoFonteTutor } from "./mascara-fontes";
import {
  dividirEmJanelas,
  janelasEmParalelo,
  trechosNaLeituraCompleta,
} from "./janelas";
import { FalhaModeloTutor, ModelosTutor, type CandidatoTutor } from "./modelos";
import { criarRedacao } from "./redacao";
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

/** Pela busca vetorial, só os primeiros depois do reranqueamento seguem. */
const mantidosPelaBusca = 5;

const semBase = (
  publicar: (mensagem: MensagemTutor) => Effect.Effect<boolean>,
  fase: Etapa,
  mensagem: string,
) =>
  publicar({ tipo: "etapa", fase, mensagem }).pipe(
    Effect.andThen(emitirRespostaFixa(publicar, "sem_base", textoTutorSemBase)),
  );

const comChaves = (fontes: readonly FonteTutor[]) => {
  const mascaradas = fontes.map(mascararFonteTutor);
  const candidatos: CandidatoTutor[] = mascaradas.map((fonte, posicao) => ({
    chave: `c${posicao}`,
    titulo: fonte.titulo,
    trecho: fonte.trecho,
  }));
  return {
    candidatos,
    porChave: new Map<string, FonteTutor>(
      mascaradas.map((fonte, posicao) => [`c${posicao}`, fonte]),
    ),
  };
};

/**
 * Escolhe o contexto da resposta. Se o catálogo liberado cabe em até quatro
 * janelas do Clef, ele lê tudo em paralelo e decide trecho a trecho; se não
 * cabe, a busca vetorial traz os mais próximos e o reranker ordena, sem Clef.
 */
const escolherContexto = (
  contexto: ContextoAutenticado,
  pergunta: string,
  historico: readonly TurnoTutor[],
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
      return null;
    }
    yield* publicar({
      tipo: "etapa",
      fase: "busca",
      mensagem: "Lendo o conteúdo liberado para você.",
    });
    const catalogo = yield* armazenamento.listarTrechos(
      contexto,
      autorizadas,
      aulaId,
      trechosNaLeituraCompleta + 1,
    );
    if (catalogo.fontes.length === 0) return null;
    const completo = comChaves(catalogo.fontes);
    const janelas =
      catalogo.fontes.length > trechosNaLeituraCompleta
        ? null
        : dividirEmJanelas(
            JSON.stringify({
              pergunta,
              historico,
              aulaAberta: catalogo.aulaAberta,
            }),
            completo.candidatos,
          );

    if (janelas !== null) {
      yield* publicar({
        tipo: "etapa",
        fase: "busca",
        mensagem:
          janelas.length === 1
            ? `Vou ler os ${completo.candidatos.length} trechos liberados de uma vez.`
            : `Vou ler os ${completo.candidatos.length} trechos liberados em ${janelas.length} partes ao mesmo tempo.`,
      });
      yield* marcar("decisao");
      const mantidas = yield* Effect.forEach(
        janelas,
        (candidatos) =>
          modelos.filtrar({
            pergunta,
            historico,
            aulaAberta:
              catalogo.aulaAberta === null
                ? null
                : mascararTextoFonteTutor(catalogo.aulaAberta),
            candidatos,
          }),
        { concurrency: janelasEmParalelo },
      );
      const chaves = new Set(mantidas.flat());
      return {
        mantidos: completo.candidatos.filter(({ chave }) => chaves.has(chave)),
        porChave: completo.porChave,
      };
    }

    yield* publicar({
      tipo: "etapa",
      fase: "busca",
      mensagem:
        "O conteúdo liberado é grande demais para ler inteiro; vou buscar os trechos mais próximos da pergunta.",
    });
    const [vetor] = yield* modelos.embeddings([pergunta]);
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
    if (encontradas.fontes.length === 0) return null;
    const proximos = comChaves(encontradas.fontes);
    yield* publicar({
      tipo: "etapa",
      fase: "busca",
      mensagem: `A busca encontrou ${proximos.candidatos.length} trechos.`,
    });
    yield* marcar("reranqueamento");
    const ordem = yield* modelos.reordenar(pergunta, proximos.candidatos);
    const catalogoProximo = new Map(
      proximos.candidatos.map((candidato) => [candidato.chave, candidato]),
    );
    const ordenados = yield* Effect.forEach(ordem, (chave) => {
      const candidato = catalogoProximo.get(chave);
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
      mensagem: `Ordenei os trechos por relevância e fiquei com os ${Math.min(mantidosPelaBusca, ordenados.length)} primeiros.`,
    });
    return {
      mantidos: ordenados.slice(0, mantidosPelaBusca),
      porChave: proximos.porChave,
    };
  });

const buscarECompor = (
  contexto: ContextoAutenticado,
  pergunta: string,
  historico: readonly TurnoTutor[],
  lgpd: boolean,
  aulaId: PerguntarTutor["aulaId"],
  marcar: (etapa: Etapa) => Effect.Effect<void>,
  publicar: (mensagem: MensagemTutor) => Effect.Effect<boolean>,
) =>
  Effect.gen(function* () {
    const modelos = yield* ModelosTutor;
    const fronteiras = yield* FronteirasTutor;
    const escolha = yield* escolherContexto(
      contexto,
      pergunta,
      historico,
      aulaId,
      marcar,
      publicar,
    );
    if (escolha === null) {
      return yield* semBase(
        publicar,
        "busca",
        "Não há trechos publicados liberados para você.",
      );
    }
    if (escolha.mantidos.length === 0) {
      return yield* semBase(
        publicar,
        "decisao",
        "Nenhum trecho sustenta uma resposta dentro do escopo.",
      );
    }
    const chavesMantidas = new Set(escolha.mantidos.map(({ chave }) => chave));
    yield* publicar({
      tipo: "etapa",
      fase: "decisao",
      mensagem: `Fontes selecionadas: ${[...new Set(escolha.mantidos.map(({ titulo }) => titulo))].join(", ")}.`,
    });
    yield* marcar("resposta");
    const trechos: TrechoRespostaTutor[] = [];
    const fecharParagrafo = (paragrafo: {
      readonly texto: string;
      readonly chaves: readonly string[];
    }) =>
      Effect.gen(function* () {
        const citadas = yield* Effect.forEach(paragrafo.chaves, (chave) => {
          const fonte = escolha.porChave.get(chave);
          if (fonte === undefined || !chavesMantidas.has(chave)) {
            return Effect.fail(
              new ModeloSemFonteTutor({
                causa: new Error("O modelo tentou citar uma fonte não mantida"),
              }),
            );
          }
          return Effect.succeed(fonte);
        });
        const texto = yield* fronteiras.mascarar(contexto, paragrafo.texto);
        const trecho: TrechoRespostaTutor = {
          texto: texto.texto,
          fontes: citadas,
        };
        yield* publicar({ tipo: "trecho", trecho });
        trechos.push(trecho);
      });
    const redacao = criarRedacao();
    yield* modelos.responder(pergunta, historico, escolha.mantidos, lgpd).pipe(
      Stream.runForEach((token) =>
        Effect.gen(function* () {
          const lido = redacao.receber(token);
          yield* Effect.forEach(lido.paragrafos, fecharParagrafo, {
            discard: true,
          });
          if (lido.rascunho !== null) {
            yield* publicar({ tipo: "fragmento", ...lido.rascunho });
          }
        }),
      ),
    );
    const sobra = redacao.encerrar();
    if (sobra.tipo === "sem_citacao") {
      return yield* Effect.fail(
        new ModeloSemFonteTutor({
          causa: new Error("A resposta terminou com texto sem fonte citada"),
        }),
      );
    }
    if (sobra.tipo === "paragrafo") yield* fecharParagrafo(sobra.paragrafo);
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
        const historico = yield* Effect.forEach(
          entrada.historico,
          (turno) =>
            Effect.all({
              pergunta: fronteiras.mascarar(contexto, turno.pergunta),
              resposta: fronteiras.mascarar(contexto, turno.resposta),
            }),
          { concurrency: 4 },
        );
        const houveMascara =
          mascarada.houveMascara ||
          historico.some(
            ({ pergunta, resposta }) =>
              pergunta.houveMascara || resposta.houveMascara,
          );
        const turnos: readonly TurnoTutor[] = historico.map(
          ({ pergunta, resposta }) => ({
            pergunta: pergunta.texto,
            resposta: resposta.texto,
          }),
        );
        yield* publicar({
          tipo: "etapa",
          fase: "mascara",
          mensagem: houveMascara
            ? "Protegi dados pessoais antes de enviar ao tutor."
            : "Concluí a verificação de dados pessoais.",
        });
        yield* marcar("crise");
        const seguranca = yield* (yield* ModelosTutor).seguranca(
          mascarada.texto,
          turnos,
        );
        yield* publicar({
          tipo: "etapa",
          fase: "crise",
          mensagem: seguranca.crise
            ? "Preparei uma orientação para pedir ajuda agora."
            : seguranca.manipulacao
              ? "A pergunta tenta mudar as regras do tutor; não vou buscar nas fontes."
              : "Verificação de segurança concluída.",
        });
        let resposta: ResultadoResposta;
        if (seguranca.crise) {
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
          resposta = seguranca.manipulacao
            ? yield* emitirRespostaFixa(publicar, "sem_base", textoTutorSemBase)
            : yield* buscarECompor(
                contexto,
                mascarada.texto,
                turnos,
                seguranca.lgpd,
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
