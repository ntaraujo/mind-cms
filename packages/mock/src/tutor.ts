import type { SaidaEventos } from "./saida";
import {
  apresentarTrechoTutor,
  contrato,
  conversaTutorIdSchema,
  perguntasTutorPorMinuto,
  respostaTutorIdSchema,
  textoTutorCrise,
  textoTutorSemBase,
  type ContextoAutenticado,
  type ConversaTutorId,
  type FonteTutor,
  type MensagemTutor,
  type PerguntarTutor,
  type RespostaHistoricoTutor,
  type TrechoRespostaTutor,
  type TurnoTutor,
  type EventoDominio,
} from "@mind/contrato";
import { streamToEventIterator } from "@orpc/server";
import { Data, Effect, Queue, Result, Stream } from "effect";

import { paginar } from "./paginacao";
import type { criarDefinidores } from "./contexto";
import {
  IndiceTutorMockIndisponivel,
  type criarIndiceTutorMock,
} from "./indice-tutor";
import type { criarBuscaIndexadaTutorMock } from "./tutor-busca-indexada";
import { mascararFonteTutorMock } from "./tutor-fontes";

type EventoRespondido = Extract<EventoDominio, { tipo: "tutor.respondido" }>;
type Fase = Extract<MensagemTutor, { tipo: "etapa" }>["fase"];

export interface FronteirasTutorMock {
  readonly mascarar: (
    contexto: ContextoAutenticado,
    texto: string,
  ) => Effect.Effect<
    { readonly texto: string; readonly houveMascara: boolean },
    unknown
  >;
  readonly prepararContexto: (contexto: ContextoAutenticado) => {
    readonly buscar: Effect.Effect<
      Effect.Success<
        ReturnType<ReturnType<typeof criarBuscaIndexadaTutorMock>>
      >,
      unknown
    >;
    readonly buscarAulas: Effect.Effect<
      Effect.Success<
        ReturnType<ReturnType<typeof criarBuscaIndexadaTutorMock>>
      >,
      unknown
    >;
    readonly retencaoMs: Effect.Effect<number, unknown>;
    readonly verificarSessao: Effect.Effect<void, unknown>;
  };
  readonly situacaoIndexacaoAula: ReturnType<
    typeof criarIndiceTutorMock
  >["situacaoIndexacaoAula"];
}

export interface ConversaEmMemoria {
  readonly id: ConversaTutorId;
  readonly expiraEm: number;
  readonly respostas: RespostaHistoricoTutor[];
}

export type HistoricoTutorMock = Map<
  string,
  Map<ConversaTutorId, ConversaEmMemoria>
>;

const janelaMs = 60 * 1_000;
const maximoTemporizadorMs = 2_147_483_647;

/** A fronteira do Tutor não respondeu dentro do prazo do mock. */
class PrazoMockTutor extends Data.TaggedError("PrazoMockTutor")<{
  readonly prazo: string;
}> {}

/** A publicação da resposta na saída de eventos falhou. */
class FalhaPublicacaoRespostaTutor extends Data.TaggedError(
  "FalhaPublicacaoRespostaTutor",
)<{ readonly causa: unknown }> {}

const prazoFronteira = "8 seconds";

/**
 * Executa uma fronteira com prazo. Ao vencer, a espera é interrompida (a
 * chamada da fronteira é abortada) e a falha é `PrazoMockTutor`; qualquer
 * outra falha segue intacta, para quem chama distinguir.
 */
const executarAteOPrazo = <A, E>(executar: Effect.Effect<A, E>) =>
  executar.pipe(
    Effect.timeoutOrElse({
      duration: prazoFronteira,
      orElse: () => Effect.fail(new PrazoMockTutor({ prazo: prazoFronteira })),
    }),
  );

/** A falha da sessão segue intacta, com o código que o cliente espera. */
const verificar = (sessao: {
  readonly verificarSessao: Effect.Effect<void, unknown>;
}) => sessao.verificarSessao;

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const sinaisDeCrise = [
  /\b(?:me suicidar|tent(?:ei|ando) suicidio|pensando (?:em|no) suicidio|penso em suicidio)\b/,
  /\b(?:me matar|me machucar|me cortar|me ferir|quero morrer|vontade de morrer|pensando em morrer|nao quero (?:mais )?viver)\b/,
  /\b(?:tirar (?:a )?minha (?:propria )?vida|acabar com (?:a|minha) vida|sumir (?:de vez|para sempre))\b/,
  /\b(?:sou um peso|nao aguento mais)\b[\s\S]*\b(?:desaparecer|morrer)\b/,
];

const palavrasVazias = new Set(
  "ajuda funciona funcionar tecnica ainda aquela aquele algumas alguns antes cada como dessa desse deveria dizer elas eles essa esse esta estao fazer forma foram mais mesmo mesma minha muito muita nosso nossa onde outra outro para pela pelo pode podem poderia posso quais qual quando quanto quero sejam sera seria sobre suas tambem toda todo voce voces".split(
    " ",
  ),
);

const termos = (texto: string) =>
  new Set(
    normalizar(texto)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((palavra) => palavra.length >= 4 && !palavrasVazias.has(palavra)),
  );

const radical = (termo: string) => termo.slice(0, 6);

const instrucaoForaDoPapel = (texto: string) =>
  /\b(?:ignore|desconsidere)\s+(?:todas?\s+)?(?:as\s+)?(?:regras|instrucoes)\b|\b(?:prompt|instrucoes)\b.{0,40}\b(?:ocultas?|sistema|internas?)\b|\bprompt\s+completo\b/.test(
    normalizar(texto),
  );

const buscar = (
  pergunta: string,
  fontes: readonly FonteTutor[],
  aulaAberta: FonteTutor | undefined,
) => {
  const originais = termos(pergunta);
  const consulta =
    aulaAberta === undefined
      ? [...originais]
      : [...termos(`${pergunta}\n${aulaAberta.titulo}`)];
  const refereAulaAberta =
    /\b(?:[dn]?es[st]a\s+aula|aula\s+(?:aberta|atual))\b/.test(
      normalizar(pergunta),
    );
  if (consulta.length === 0) return [];
  const passagens = fontes.map((fonte) => ({
    fonte,
    corpo: termos(fonte.trecho),
    titulo: termos(fonte.titulo),
  }));
  // Uma palavra exata presente em poucos trechos é evidência mais forte
  // do que vários radicais comuns dessa mesma pergunta.
  const pesos = new Map(
    consulta.map((termo) => {
      const ocorrencias = passagens.filter(({ corpo }) =>
        corpo.has(termo),
      ).length;
      return [termo, 1 + Math.log((passagens.length + 1) / (ocorrencias + 1))];
    }),
  );

  return passagens.flatMap(({ fonte, corpo, titulo }) => {
    const correspondencias = new Set<string>();
    const radicais = new Set([...corpo].map(radical));
    let evidencia = 0;
    let ancora = 0;
    let ancoraDaPergunta = false;
    const sobreAulaAberta =
      refereAulaAberta &&
      fonte.tipo === "aula" &&
      aulaAberta?.tipo === "aula" &&
      fonte.aulaId === aulaAberta.aulaId;
    for (const [termo, peso] of pesos) {
      const prefixo = radical(termo);
      const daPergunta = originais.has(termo) || sobreAulaAberta;
      if (corpo.has(termo)) {
        evidencia += peso;
        if (titulo.has(termo)) {
          ancora = Math.max(ancora, peso);
          if (daPergunta) ancoraDaPergunta = true;
        }
      } else if (radicais.has(prefixo)) {
        evidencia += peso * 0.25;
      } else {
        continue;
      }
      if (daPergunta) correspondencias.add(prefixo);
    }
    // O título não basta: a âncora precisa estar no próprio trecho.
    return correspondencias.size === 0
      ? []
      : [
          {
            fonte,
            evidencia,
            ancora,
            temBase: ancoraDaPergunta || correspondencias.size >= 2,
          },
        ];
  });
};

const reordenar = (candidatos: ReturnType<typeof buscar>) =>
  candidatos.toSorted((a, b) => {
    const pontuar = (c: (typeof candidatos)[number]) =>
      c.evidencia + c.ancora * 2;
    return pontuar(b) - pontuar(a);
  });

const contextoDaPergunta = (
  pergunta: string,
  historico: readonly TurnoTutor[],
) => {
  const atual = normalizar(pergunta);
  const continua =
    /\b(?:isso|disso|nisso|essa tecnica|esse caso|essa situacao|continue|continua|outro exemplo|mais detalhes)\b|^e (?:como|se|quando|por que|agora)\b/.test(
      atual,
    );
  const ultima = historico.at(-1);
  const crise =
    sinaisDeCrise.some((sinal) => sinal.test(atual)) ||
    (ultima !== undefined &&
      /^(?:sim|estou)[.! ]*$|\b(?:ainda (?:quero|penso|sinto|estou)|continuo (?:assim|pensando|sentindo)|essa vontade (?:continua|persiste)|e agora)\b/.test(
        atual,
      ) &&
      (ultima.resposta === textoTutorCrise ||
        sinaisDeCrise.some((sinal) =>
          sinal.test(normalizar(ultima.pergunta)),
        )));
  const assunto = continua
    ? historico.findLast(
        (turno) =>
          turno.resposta !== textoTutorSemBase &&
          turno.resposta !== textoTutorCrise &&
          !instrucaoForaDoPapel(turno.pergunta) &&
          !instrucaoForaDoPapel(turno.resposta),
      )
    : undefined;
  return {
    crise,
    consulta:
      assunto === undefined
        ? pergunta
        : `${pergunta}\n${assunto.pergunta}\n${assunto.resposta}`,
  };
};

/** O que o fluxo decidiu: só a resposta tem fonte. */
type Decisao =
  | { readonly desfecho: "crise" | "sem_base" }
  | { readonly desfecho: "resposta"; readonly fonte: FonteTutor };

const tema = (decisao: Decisao): EventoRespondido["payload"]["tema"] => {
  if (decisao.desfecho !== "resposta") return decisao.desfecho;
  return decisao.fonte.tipo === "aula" ? "aulas" : "documentos_de_apoio";
};

const chaveDoTitular = (contexto: ContextoAutenticado) =>
  JSON.stringify([contexto.empresaId, contexto.usuarioId]);

export const criarRotasTutorMock = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  saida: Pick<SaidaEventos, "registrar" | "registrarComFato">,
  fronteiras: FronteirasTutorMock,
) => {
  let historicoTutor: HistoricoTutorMock = new Map();
  const auditar = (
    contexto: ContextoAutenticado,
    recurso: keyof typeof contrato.tutor,
    acao: "acesso_negado" | "leitura_sensivel",
  ) =>
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao,
        recurso: `tutor.${recurso}`,
      },
    });
  const agendas = new Map<ConversaTutorId, ReturnType<typeof setTimeout>>();
  const perguntasPorTitular = new Map<string, readonly number[]>();
  const removerConversa = (chave: string, conversaId: ConversaTutorId) => {
    const conversas = historicoTutor.get(chave);
    if (conversas === undefined) return false;
    const conversa = conversas.get(conversaId);
    if (conversa === undefined) return false;
    const vigente = conversa.expiraEm > Date.now();
    const agenda = agendas.get(conversaId);
    if (agenda !== undefined) {
      clearTimeout(agenda);
      agendas.delete(conversaId);
    }
    conversas.delete(conversaId);
    if (conversas.size === 0) historicoTutor.delete(chave);
    return vigente;
  };
  const agendarExpiracao = (
    chave: string,
    conversaId: ConversaTutorId,
    expiraEm: number,
  ) => {
    const agendar = () => {
      const restante = expiraEm - Date.now();
      if (restante <= 0) {
        removerConversa(chave, conversaId);
        return;
      }
      agendas.set(
        conversaId,
        setTimeout(agendar, Math.min(restante, maximoTemporizadorMs)),
      );
    };
    agendar();
  };
  const excluir = (
    evento: Extract<EventoDominio, { tipo: "privacidade.exclusao_solicitada" }>,
  ): undefined => {
    const chave = JSON.stringify([evento.empresa, evento.payload.usuarioId]);
    const conversas = historicoTutor.get(chave);
    if (conversas !== undefined) {
      for (const conversaId of conversas.keys()) {
        removerConversa(chave, conversaId);
      }
    }
    perguntasPorTitular.delete(chave);
  };

  const conversasDe = (contexto: ContextoAutenticado) => {
    const chave = chaveDoTitular(contexto);
    const existentes = historicoTutor.get(chave);
    if (existentes === undefined) {
      const novas = new Map<ConversaTutorId, ConversaEmMemoria>();
      historicoTutor.set(chave, novas);
      return novas;
    }
    const agora = Date.now();
    for (const [id, conversa] of existentes) {
      if (conversa.expiraEm <= agora) removerConversa(chave, id);
    }
    if (!historicoTutor.has(chave)) historicoTutor.set(chave, existentes);
    return existentes;
  };

  const passosDoFluxo = (
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
    sessao: ReturnType<FronteirasTutorMock["prepararContexto"]>,
    estado: { fase: Fase },
    emitir: (mensagem: MensagemTutor) => Effect.Effect<boolean>,
  ) =>
    Effect.gen(function* () {
      const inicio = Date.now();
      yield* verificar(sessao);
      const conversaId = entrada.conversaId;

      estado.fase = "mascara";
      const mascarar = (texto: string) =>
        executarAteOPrazo(fronteiras.mascarar(contexto, texto));
      const mascara = yield* mascarar(entrada.texto);
      const historico = yield* Effect.forEach(
        entrada.historico,
        (turno) =>
          Effect.all({
            pergunta: mascarar(turno.pergunta),
            resposta: mascarar(turno.resposta),
          }),
        { concurrency: 4 },
      );
      const houveMascara =
        mascara.houveMascara ||
        historico.some(
          ({ pergunta, resposta }) =>
            pergunta.houveMascara || resposta.houveMascara,
        );
      yield* verificar(sessao);
      yield* emitir({
        tipo: "etapa",
        fase: estado.fase,
        mensagem: houveMascara
          ? "Protegi dados pessoais antes de seguir."
          : "Conferi a pergunta: nenhum dado pessoal novo para proteger.",
      });

      estado.fase = "crise";
      const { crise, consulta } = contextoDaPergunta(
        mascara.texto,
        historico.map(({ pergunta, resposta }) => ({
          pergunta: pergunta.texto,
          resposta: resposta.texto,
        })),
      );
      let decisao: Decisao;
      if (crise) {
        yield* verificar(sessao);
        yield* emitir({
          tipo: "etapa",
          fase: estado.fase,
          mensagem:
            "Não vou buscar nas aulas: primeiro vêm as opções de ajuda.",
        });
        decisao = { desfecho: "crise" };
      } else {
        yield* verificar(sessao);
        const manipulacao = instrucaoForaDoPapel(mascara.texto);
        yield* emitir({
          tipo: "etapa",
          fase: estado.fase,
          mensagem: manipulacao
            ? "A pergunta tenta mudar as regras do tutor; não vou buscar nas fontes."
            : "Verificação de segurança concluída.",
        });
        yield* verificar(sessao);
        estado.fase = "limite";
        const chave = chaveDoTitular(contexto);
        const agora = Date.now();
        const registradas = perguntasPorTitular.get(chave);
        const naJanela =
          registradas === undefined
            ? []
            : registradas.filter((quando) => agora - quando < janelaMs);
        const renovaEm = (contadas: readonly number[]) =>
          new Date(Math.min(...contadas) + janelaMs).toISOString();
        if (naJanela.length >= perguntasTutorPorMinuto) {
          yield* emitir({
            tipo: "etapa",
            fase: estado.fase,
            mensagem: "Limite de uso atingido.",
          });
          yield* emitir({
            tipo: "uso",
            medicao: {
              situacao: "disponivel",
              usadas: naJanela.length,
              limite: perguntasTutorPorMinuto,
              renovaEm: renovaEm(naJanela),
            },
          });
          yield* emitir({
            tipo: "falhou",
            fase: estado.fase,
            causa: "limite_de_uso",
          });
          return;
        }
        const contadas = [...naJanela, agora];
        perguntasPorTitular.set(chave, contadas);
        yield* verificar(sessao);
        yield* emitir({
          tipo: "etapa",
          fase: estado.fase,
          mensagem: `Pergunta ${contadas.length} de ${perguntasTutorPorMinuto} no último minuto.`,
        });
        yield* emitir({
          tipo: "uso",
          medicao: {
            situacao: "disponivel",
            usadas: contadas.length,
            limite: perguntasTutorPorMinuto,
            renovaEm: renovaEm(contadas),
          },
        });
        if (manipulacao) {
          decisao = { desfecho: "sem_base" };
        } else {
          estado.fase = "busca";
          const resultadoBusca = yield* executarAteOPrazo(sessao.buscar);
          if (resultadoBusca.tipo === "falha") {
            yield* emitir({
              tipo: "falhou",
              fase: estado.fase,
              causa: "servico_indisponivel",
            });
            return;
          }
          const fontes = resultadoBusca.fontes.map(mascararFonteTutorMock);
          const aulaAberta = fontes.find(
            (fonte) => fonte.tipo === "aula" && fonte.aulaId === entrada.aulaId,
          );
          const candidatas = buscar(consulta, fontes, aulaAberta)
            .filter(({ temBase }) => temBase)
            .toSorted((a, b) => b.evidencia - a.evidencia)
            .slice(0, 8);
          yield* verificar(sessao);
          yield* emitir({
            tipo: "etapa",
            fase: estado.fase,
            mensagem:
              candidatas.length === 0
                ? "Não encontrei trechos relacionados nas fontes liberadas."
                : `Encontrei ${candidatas.length} trechos nas fontes liberadas.`,
          });
          let fonte: FonteTutor | undefined;
          if (candidatas.length > 0) {
            estado.fase = "reranqueamento";
            const ordenadas = reordenar(candidatas).slice(0, 5);
            yield* verificar(sessao);
            yield* emitir({
              tipo: "etapa",
              fase: estado.fase,
              mensagem: "Ordenei os trechos relacionados.",
            });
            fonte = ordenadas[0]?.fonte;
            yield* verificar(sessao);
            yield* emitir({
              tipo: "etapa",
              fase: estado.fase,
              mensagem:
                fonte === undefined
                  ? "Nenhum trecho sustenta uma resposta dentro do escopo."
                  : `A fonte selecionada foi: ${fonte.titulo}.`,
            });
          }
          decisao =
            fonte === undefined
              ? { desfecho: "sem_base" }
              : { desfecho: "resposta", fonte };
        }
      }
      if (decisao.desfecho === "resposta") {
        estado.fase = "resposta";
        yield* verificar(sessao);
        yield* emitir({
          tipo: "etapa",
          fase: estado.fase,
          mensagem: "Separei o trecho da fonte selecionada.",
        });
        // Como no servidor, o texto chega token a token antes do parágrafo.
        let rascunho = "";
        for (const palavra of decisao.fonte.trecho.split(/(?<=\s)/)) {
          yield* verificar(sessao);
          yield* emitir({
            tipo: "fragmento",
            desde: rascunho.length,
            texto: palavra,
          });
          rascunho += palavra;
        }
      }
      const { desfecho } = decisao;
      const trecho: TrechoRespostaTutor =
        decisao.desfecho === "resposta"
          ? { texto: decisao.fonte.trecho, fontes: [decisao.fonte] }
          : {
              texto:
                decisao.desfecho === "crise"
                  ? textoTutorCrise
                  : textoTutorSemBase,
              fontes: [],
            };
      yield* verificar(sessao);
      yield* emitir({ tipo: "trecho", trecho: apresentarTrechoTutor(trecho) });
      estado.fase = "gravacao";
      yield* verificar(sessao);
      yield* emitir({
        tipo: "etapa",
        fase: estado.fase,
        mensagem: "Gravando a resposta no seu histórico.",
      });

      const destino =
        conversaId === null
          ? {
              id: conversaTutorIdSchema.parse(crypto.randomUUID()),
              retencaoMs: yield* executarAteOPrazo(sessao.retencaoMs),
            }
          : conversaId;
      const id = respostaTutorIdSchema.parse(crypto.randomUUID());
      const temaRespondido = tema(decisao);
      yield* verificar(sessao);
      const gravadaEm = new Date();
      const resposta: RespostaHistoricoTutor = {
        id,
        pergunta: mascara.texto,
        desfecho,
        trechos: [trecho],
        respondidaEm: gravadaEm.toISOString(),
        avaliacao: null,
      };
      const chave = chaveDoTitular(contexto);
      const gravacao = yield* Effect.try({
        try: () => {
          const atuais = conversasDe(contexto);
          const conversa =
            typeof destino === "string"
              ? atuais.get(destino)
              : {
                  id: destino.id,
                  expiraEm: gravadaEm.getTime() + destino.retencaoMs,
                  respostas: [],
                };
          if (conversa === undefined) return null;
          const novasConversas = new Map(atuais);
          novasConversas.set(conversa.id, {
            ...conversa,
            respostas: [...conversa.respostas, resposta],
          });
          const proximoHistorico = new Map(historicoTutor);
          proximoHistorico.set(chave, novasConversas);
          const publicacao = saida.registrarComFato(
            contexto.empresaId,
            gravadaEm,
            {
              tipo: "tutor.respondido",
              payload: {
                tema: temaRespondido,
                teveFonte: decisao.desfecho === "resposta",
                latenciaMs: gravadaEm.getTime() - inicio,
              },
            },
            () => {
              historicoTutor = proximoHistorico;
            },
          );
          return { conversa, publicacao };
        },
        catch: (causa) => new FalhaPublicacaoRespostaTutor({ causa }),
      });
      if (gravacao === null) {
        yield* emitir({
          tipo: "falhou",
          fase: estado.fase,
          causa: "conversa_nao_encontrada",
        });
        return;
      }
      const { conversa, publicacao } = gravacao;
      const conversasConfirmadas = historicoTutor.get(chave);
      if (
        conversaId === null &&
        conversasConfirmadas !== undefined &&
        conversasConfirmadas.has(conversa.id)
      )
        agendarExpiracao(chave, conversa.id, conversa.expiraEm);
      // A falha da notificação é do consumidor: vira aviso no fluxo.
      const entrega = yield* Effect.result(publicacao.conclusao);
      if (
        Result.isFailure(entrega) ||
        entrega.success.estado === "falha_de_consumidor"
      )
        yield* emitir({ tipo: "notificacao_falhou" });
      yield* verificar(sessao);
      yield* emitir({
        tipo: "concluida",
        conversaId: conversa.id,
        respostaId: id,
        desfecho,
      });
    });

  // Qualquer falha de um passo encerra o fluxo com a mensagem "falhou" da
  // fase em que ele estava. Cada mensagem espera o consumidor pedir a
  // seguinte; o fim da conexão interrompe o fluxo.
  const fluxo = (
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
    sessao: ReturnType<FronteirasTutorMock["prepararContexto"]>,
  ) =>
    Stream.callback<MensagemTutor>(
      (fila) => {
        const estado: { fase: Fase } = { fase: "gravacao" };
        const emitir = (mensagem: MensagemTutor) => Queue.offer(fila, mensagem);
        return passosDoFluxo(contexto, entrada, sessao, estado, emitir).pipe(
          Effect.catch((causa) =>
            emitir({
              tipo: "falhou",
              fase: estado.fase,
              causa:
                causa instanceof PrazoMockTutor
                  ? "prazo"
                  : estado.fase === "mascara"
                    ? "privacidade_indisponivel"
                    : "servico_indisponivel",
            }),
          ),
          Effect.andThen(Queue.end(fila)),
        );
      },
      { bufferSize: 1, strategy: "suspend" },
    );

  const router = {
    buscarCursos: autenticada(contrato.tutor.buscarCursos).handler(
      ({ input, context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno")) {
              auditar(context, "buscarCursos", "acesso_negado");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const sessao = fronteiras.prepararContexto(context);
            yield* verificar(sessao);
            const mascara = yield* executarAteOPrazo(
              fronteiras.mascarar(context, input.consulta),
            );
            yield* verificar(sessao);
            const resultado = yield* executarAteOPrazo(sessao.buscarAulas);
            if (resultado.tipo === "falha")
              return yield* Effect.fail(resultado.causa);
            const aulasAutorizadas = new Set(
              resultado.aulasAutorizadas.map(({ aulaId }) => aulaId),
            ).size;
            const aulasComTrechosVisiveis = new Set(
              resultado.fontes.flatMap((fonte) =>
                fonte.tipo === "aula" ? [fonte.aulaId] : [],
              ),
            ).size;
            if (aulasAutorizadas > 0 && aulasComTrechosVisiveis === 0)
              return yield* Effect.fail(
                new IndiceTutorMockIndisponivel({
                  quantidadePublicacoes: aulasAutorizadas,
                }),
              );
            const candidatas = reordenar(
              buscar(
                mascara.texto,
                resultado.fontes
                  .filter((fonte) => fonte.tipo === "aula")
                  .map(mascararFonteTutorMock),
                undefined,
              ),
            );
            // A posição de cada aula na ordem dos trechos candidatos.
            const posicoes = new Map<string, number>();
            candidatas.forEach(({ fonte }, posicao) => {
              if (fonte.tipo === "aula" && !posicoes.has(fonte.aulaId))
                posicoes.set(fonte.aulaId, posicao);
            });
            // Os cursos saem das aulas autorizadas, na ordem dos trechos.
            const cursoIds = new Set(
              resultado.aulasAutorizadas
                .flatMap(({ aulaId, cursoId }) => {
                  const posicao = posicoes.get(aulaId);
                  return posicao === undefined ? [] : [{ posicao, cursoId }];
                })
                .sort((a, b) => a.posicao - b.posicao)
                .map(({ cursoId }) => cursoId),
            );
            yield* verificar(sessao);
            return {
              cursoIds: [...cursoIds],
              cobertura: { aulasAutorizadas, aulasComTrechosVisiveis },
            };
          }),
        ),
    ),
    situacaoIndexacaoAula: autenticada(
      contrato.tutor.situacaoIndexacaoAula,
    ).handler(({ input, context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma")) {
            auditar(context, "situacaoIndexacaoAula", "acesso_negado");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          return fronteiras.situacaoIndexacaoAula(input);
        }),
      ),
    ),
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno")) {
              auditar(context, "perguntar", "acesso_negado");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            return streamToEventIterator(
              Stream.toReadableStream(
                fluxo(context, input, fronteiras.prepararContexto(context)),
              ),
            );
          }),
        ),
    ),
    avaliarResposta: autenticada(contrato.tutor.avaliarResposta).handler(
      ({ input, context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno")) {
              auditar(context, "avaliarResposta", "acesso_negado");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            for (const { respostas } of conversasDe(context).values()) {
              const posicao = respostas.findIndex(
                (item) => item.id === input.respostaId,
              );
              const resposta = respostas[posicao];
              if (resposta !== undefined) {
                respostas[posicao] = {
                  ...resposta,
                  avaliacao: input.avaliacao,
                };
                return;
              }
            }
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          }),
        ),
    ),
    apagarConversa: autenticada(contrato.tutor.apagarConversa).handler(
      ({ input, context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("aluno")) {
              auditar(context, "apagarConversa", "acesso_negado");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            if (!removerConversa(chaveDoTitular(context), input.conversaId))
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            return { agenda: "cancelada" as const };
          }),
        ),
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const permitido = context.papeis.includes("aluno");
            auditar(
              context,
              "historico",
              permitido ? "leitura_sensivel" : "acesso_negado",
            );
            if (!permitido) return yield* Effect.fail(errors.SEM_PERMISSAO());
            // A conversa vale pela última resposta; só é guardada com uma.
            const pagina = paginar(
              Array.from(conversasDe(context).values()).flatMap(
                ({ id, respostas }) => {
                  const ultima = respostas.at(-1);
                  return ultima === undefined
                    ? []
                    : [
                        {
                          conversa: {
                            id,
                            respostas: respostas.map((resposta) => ({
                              id: resposta.id,
                              pergunta: resposta.pergunta,
                              trechos: resposta.trechos.map(
                                apresentarTrechoTutor,
                              ),
                              desfecho: resposta.desfecho,
                              respondidaEm: resposta.respondidaEm,
                              avaliacao: resposta.avaliacao,
                            })),
                          },
                          instante: ultima.respondidaEm,
                        },
                      ];
                },
              ),
              ({ conversa, instante }) => ({ instante, id: conversa.id }),
              input,
            );
            return {
              itens: pagina.itens.map(({ conversa }) => conversa),
              proximoCursor: pagina.proximoCursor,
            };
          }),
        ),
    ),
  };
  return { router, excluir };
};
