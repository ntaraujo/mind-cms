import type { SaidaEventos } from "./saida";
import {
  contrato,
  conversaTutorIdSchema,
  respostaTutorIdSchema,
  textoTutorSemBase,
  type ContextoAutenticado,
  type ConversaTutorId,
  type FonteTutor,
  type MensagemTutor,
  type PerguntarTutor,
  type RespostaHistoricoTutor,
  type TrechoRespostaTutor,
  type EventoDominio,
} from "@mind/contrato";
import { Effect, Result } from "effect";

import { paginar } from "./paginacao";
import type { criarDefinidores } from "./contexto";
import type { criarIndiceTutorMock } from "./indice-tutor";
import type { criarBuscaIndexadaTutorMock } from "./tutor-busca-indexada";
import { mascararFonteTutorMock } from "./tutor-fontes";

type Desfecho = RespostaHistoricoTutor["desfecho"];
type EventoRespondido = Extract<EventoDominio, { tipo: "tutor.respondido" }>;
type Fase = Extract<MensagemTutor, { tipo: "etapa" }>["fase"];

export interface FronteirasTutorMock {
  readonly ouvir: SaidaEventos["ouvir"];
  readonly mascarar: (
    contexto: ContextoAutenticado,
    texto: string,
    signal: AbortSignal,
  ) => Promise<{ readonly texto: string; readonly houveMascara: boolean }>;
  readonly prepararContexto: (contexto: ContextoAutenticado) => {
    readonly buscar: (
      signal: AbortSignal,
    ) => ReturnType<ReturnType<typeof criarBuscaIndexadaTutorMock>>;
    readonly buscarAulas: (
      signal: AbortSignal,
    ) => ReturnType<ReturnType<typeof criarBuscaIndexadaTutorMock>>;
    readonly retencaoMs: (signal: AbortSignal) => Promise<number>;
    readonly verificarSessao: () => void;
  };
  readonly situacaoIndexacaoAula: ReturnType<
    typeof criarIndiceTutorMock
  >["situacaoIndexacaoAula"];
  readonly historico: ReturnType<SaidaEventos["criarHistoricoTutor"]>;
  readonly publicar: SaidaEventos["registrarRespostaTutor"];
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

// Igual ao servidor: o rate limit nativo do Worker libera 10 por minuto.
const limitePorMinuto = 10;
const janelaMs = 60 * 1_000;
const maximoTemporizadorMs = 2_147_483_647;

class PrazoMockTutor extends Error {}

const executarAteOPrazo = async <A>(
  executar: (signal: AbortSignal) => Promise<A>,
): Promise<A> => {
  const signal = AbortSignal.timeout(8_000);
  let aoExpirar = () => {};
  const prazo = new Promise<never>((_, rejeitar) => {
    aoExpirar = () =>
      rejeitar(new PrazoMockTutor("Prazo do mock do Tutor esgotado"));
    signal.addEventListener("abort", aoExpirar, { once: true });
  });
  return Effect.runPromise(
    Effect.tryPromise({
      try: () => Promise.race([executar(signal), prazo]),
      // A rejeição segue intacta: quem chama distingue PrazoMockTutor.
      catch: (causa): unknown => causa,
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => signal.removeEventListener("abort", aoExpirar)),
      ),
    ),
  );
};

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

const textoDeCrise =
  "Sinto muito que esteja passando por isso. Obrigado por contar. Se você corre risco agora ou já se machucou, ligue para o SAMU (192) ou vá a um pronto-socorro. " +
  "Se puder, chame alguém de confiança para ficar com você. O CVV atende de graça, 24 horas, pelo 188 e em cvv.org.br. Não consigo monitorar você nem chamar ajuda por você.";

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

const buscar = (pergunta: string, fontes: readonly FonteTutor[]) => {
  const consulta = [...termos(pergunta)];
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
    for (const [termo, peso] of pesos) {
      const prefixo = radical(termo);
      if (corpo.has(termo)) {
        evidencia += peso;
        if (titulo.has(termo)) ancora = Math.max(ancora, peso);
      } else if (radicais.has(prefixo)) {
        evidencia += peso * 0.25;
      } else {
        continue;
      }
      correspondencias.add(prefixo);
    }
    // O título não basta: a âncora precisa estar no próprio trecho.
    return correspondencias.size === 0
      ? []
      : [
          {
            fonte,
            evidencia,
            ancora,
            temBase: ancora > 0 || correspondencias.size >= 2,
          },
        ];
  });
};

const reordenar = (
  candidatos: ReturnType<typeof buscar>,
  aulaId: PerguntarTutor["aulaId"],
) =>
  candidatos.toSorted((a, b) => {
    const pontuar = (c: (typeof candidatos)[number]) =>
      c.evidencia +
      c.ancora * 2 +
      (c.temBase && c.fonte.tipo === "aula" && c.fonte.aulaId === aulaId
        ? 1
        : 0);
    return pontuar(b) - pontuar(a);
  });

const decidir = (pergunta: string, candidatos: ReturnType<typeof buscar>) =>
  instrucaoForaDoPapel(pergunta)
    ? undefined
    : candidatos.find(({ temBase }) => temBase)?.fonte;

const tema = (
  desfecho: Desfecho,
  fonte: FonteTutor | undefined,
): EventoRespondido["payload"]["tema"] => {
  if (desfecho !== "resposta") return desfecho;
  if (fonte === undefined) throw new Error("Resposta do Tutor sem fonte");
  return fonte.tipo === "aula" ? "aulas" : "documentos_de_apoio";
};

const chaveDoTitular = (contexto: ContextoAutenticado) =>
  JSON.stringify([contexto.empresaId, contexto.usuarioId]);

export const criarRotasTutorMock = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  fronteiras: FronteirasTutorMock,
) => {
  const agendas = new Map<ConversaTutorId, ReturnType<typeof setTimeout>>();
  const perguntasPorTitular = new Map<string, readonly number[]>();
  const removerConversa = (chave: string, conversaId: ConversaTutorId) => {
    const conversas = fronteiras.historico.valor.get(chave);
    if (conversas === undefined || !conversas.has(conversaId)) return false;
    const agenda = agendas.get(conversaId);
    if (agenda !== undefined) {
      clearTimeout(agenda);
      agendas.delete(conversaId);
    }
    conversas.delete(conversaId);
    if (conversas.size === 0) fronteiras.historico.valor.delete(chave);
    return true;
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
  fronteiras.ouvir((evento) => {
    if (evento.tipo !== "privacidade.exclusao_solicitada") return;
    const chave = JSON.stringify([evento.empresa, evento.payload.usuarioId]);
    const conversas = fronteiras.historico.valor.get(chave);
    if (conversas !== undefined) {
      for (const conversaId of conversas.keys()) {
        removerConversa(chave, conversaId);
      }
    }
    perguntasPorTitular.delete(chave);
  });

  const conversasDe = (contexto: ContextoAutenticado) => {
    const chave = chaveDoTitular(contexto);
    const existentes = fronteiras.historico.valor.get(chave);
    if (existentes === undefined) {
      const novas = new Map<ConversaTutorId, ConversaEmMemoria>();
      fronteiras.historico.valor.set(chave, novas);
      return novas;
    }
    const agora = Date.now();
    for (const [id, conversa] of existentes) {
      if (conversa.expiraEm <= agora) removerConversa(chave, id);
    }
    if (!fronteiras.historico.valor.has(chave))
      fronteiras.historico.valor.set(chave, existentes);
    return existentes;
  };

  async function* passosDoFluxo(
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
    sessao: ReturnType<FronteirasTutorMock["prepararContexto"]>,
    estado: { fase: Fase },
  ): AsyncGenerator<MensagemTutor> {
    const inicio = Date.now();
    sessao.verificarSessao();
    const conversas = conversasDe(contexto);
    const conversaId = entrada.conversaId;
    if (conversaId !== null && !conversas.has(conversaId)) {
      yield {
        tipo: "falhou",
        fase: estado.fase,
        causa: "conversa_nao_encontrada",
      };
      return;
    }

    estado.fase = "mascara";
    const mascara = await executarAteOPrazo((signal) =>
      fronteiras.mascarar(contexto, entrada.texto, signal),
    );
    sessao.verificarSessao();
    yield {
      tipo: "etapa",
      fase: estado.fase,
      mensagem: mascara.houveMascara
        ? "Protegi dados pessoais antes de seguir."
        : "Conferi a pergunta: nenhum dado pessoal novo para proteger.",
    };

    estado.fase = "crise";
    let desfecho: Desfecho;
    let fonte: FonteTutor | undefined;
    if (sinaisDeCrise.some((sinal) => sinal.test(normalizar(mascara.texto)))) {
      sessao.verificarSessao();
      yield {
        tipo: "etapa",
        fase: estado.fase,
        mensagem: "Não vou buscar nas aulas: primeiro vêm as opções de ajuda.",
      };
      desfecho = "crise";
    } else {
      sessao.verificarSessao();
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
      if (naJanela.length >= limitePorMinuto) {
        yield {
          tipo: "uso",
          medicao: {
            situacao: "disponivel",
            usadas: naJanela.length,
            limite: limitePorMinuto,
            renovaEm: renovaEm(naJanela),
          },
        };
        yield { tipo: "falhou", fase: estado.fase, causa: "limite_de_uso" };
        return;
      }
      const contadas = [...naJanela, agora];
      perguntasPorTitular.set(chave, contadas);
      sessao.verificarSessao();
      yield {
        tipo: "etapa",
        fase: estado.fase,
        mensagem: `Pergunta ${contadas.length} de ${limitePorMinuto} no último minuto.`,
      };
      yield {
        tipo: "uso",
        medicao: {
          situacao: "disponivel",
          usadas: contadas.length,
          limite: limitePorMinuto,
          renovaEm: renovaEm(contadas),
        },
      };
      estado.fase = "busca";
      const resultadoBusca = await executarAteOPrazo((signal) =>
        sessao.buscar(signal),
      );
      if (resultadoBusca.tipo === "falha") {
        yield {
          tipo: "falhou",
          fase: estado.fase,
          causa: "servico_indisponivel",
        };
        return;
      }
      const candidatas = buscar(
        mascara.texto,
        resultadoBusca.fontes.map(mascararFonteTutorMock),
      );
      sessao.verificarSessao();
      yield {
        tipo: "etapa",
        fase: estado.fase,
        mensagem:
          candidatas.length === 0
            ? "Não encontrei trechos relacionados nas fontes liberadas."
            : `Encontrei ${candidatas.length} trechos nas fontes liberadas.`,
      };
      if (candidatas.length > 0) {
        estado.fase = "reranqueamento";
        const ordenadas = reordenar(candidatas, entrada.aulaId);
        sessao.verificarSessao();
        yield {
          tipo: "etapa",
          fase: estado.fase,
          mensagem: "Ordenei os trechos relacionados.",
        };
        estado.fase = "decisao";
        fonte = decidir(mascara.texto, ordenadas);
        sessao.verificarSessao();
        yield {
          tipo: "etapa",
          fase: estado.fase,
          mensagem:
            fonte === undefined
              ? "Nenhum trecho sustenta uma resposta dentro do escopo."
              : `A fonte selecionada foi: ${fonte.titulo}.`,
        };
      }
      desfecho = fonte === undefined ? "sem_base" : "resposta";
    }
    if (fonte !== undefined) {
      estado.fase = "resposta";
      sessao.verificarSessao();
      yield {
        tipo: "etapa",
        fase: estado.fase,
        mensagem: "Separei o trecho da fonte selecionada.",
      };
    }
    if (fonte !== undefined) {
      // Como no servidor, o texto chega token a token antes do parágrafo.
      let rascunho = "";
      for (const palavra of fonte.trecho.split(/(?<=\s)/)) {
        sessao.verificarSessao();
        yield { tipo: "fragmento", desde: rascunho.length, texto: palavra };
        rascunho += palavra;
      }
    }
    const trecho: TrechoRespostaTutor =
      fonte === undefined
        ? {
            texto: desfecho === "crise" ? textoDeCrise : textoTutorSemBase,
            fontes: [],
          }
        : { texto: fonte.trecho, fontes: [fonte] };
    sessao.verificarSessao();
    yield { tipo: "trecho", trecho };
    estado.fase = "gravacao";
    sessao.verificarSessao();
    yield {
      tipo: "etapa",
      fase: estado.fase,
      mensagem: "Gravando a resposta no seu histórico.",
    };

    const gravadaEm = new Date();
    const conversa =
      conversaId === null
        ? {
            id: conversaTutorIdSchema.parse(crypto.randomUUID()),
            expiraEm:
              gravadaEm.getTime() +
              (await executarAteOPrazo((signal) => sessao.retencaoMs(signal))),
            respostas: [],
          }
        : conversasDe(contexto).get(conversaId);
    if (conversa === undefined) {
      yield {
        tipo: "falhou",
        fase: estado.fase,
        causa: "conversa_nao_encontrada",
      };
      return;
    }
    const id = respostaTutorIdSchema.parse(crypto.randomUUID());
    const temaRespondido = tema(desfecho, fonte);
    sessao.verificarSessao();
    const resposta: RespostaHistoricoTutor = {
      id,
      pergunta: mascara.texto,
      desfecho,
      trechos: [trecho],
      respondidaEm: gravadaEm.toISOString(),
      avaliacao: null,
    };
    const chave = chaveDoTitular(contexto);
    const conversasAtuais = conversasDe(contexto);
    const novasConversas = new Map(conversasAtuais);
    novasConversas.set(conversa.id, {
      ...conversa,
      respostas: [...conversa.respostas, resposta],
    });
    const proximoHistorico = new Map(fronteiras.historico.valor);
    proximoHistorico.set(chave, novasConversas);
    const publicacao = fronteiras.publicar(
      contexto.empresaId,
      gravadaEm,
      {
        tema: temaRespondido,
        teveFonte: fonte !== undefined,
        latenciaMs: gravadaEm.getTime() - inicio,
      },
      fronteiras.historico,
      proximoHistorico,
    );
    const conversasConfirmadas = fronteiras.historico.valor.get(chave);
    if (
      conversaId === null &&
      conversasConfirmadas !== undefined &&
      conversasConfirmadas.has(conversa.id)
    )
      agendarExpiracao(chave, conversa.id, conversa.expiraEm);
    const entrega = await Effect.runPromise(
      Effect.result(
        Effect.tryPromise({
          try: () => publicacao.conclusao,
          catch: (causa): unknown => causa,
        }),
      ),
    );
    if (
      Result.isFailure(entrega) ||
      entrega.success.estado === "falha_de_consumidor"
    )
      yield { tipo: "notificacao_falhou" };
    sessao.verificarSessao();
    yield {
      tipo: "concluida",
      conversaId: conversa.id,
      respostaId: id,
      desfecho,
    };
  }

  // Qualquer falha de um passo encerra o fluxo com a mensagem "falhou" da
  // fase em que ele estava.
  async function* fluxo(
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
    sessao: ReturnType<FronteirasTutorMock["prepararContexto"]>,
  ): AsyncGenerator<MensagemTutor> {
    const estado: { fase: Fase } = { fase: "gravacao" };
    const passos = passosDoFluxo(contexto, entrada, sessao, estado);
    for (;;) {
      const passo = await Effect.runPromise(
        Effect.result(
          Effect.tryPromise({
            try: () => passos.next(),
            catch: (causa) =>
              causa instanceof PrazoMockTutor
                ? "prazo"
                : estado.fase === "mascara"
                  ? "privacidade_indisponivel"
                  : "servico_indisponivel",
          }),
        ),
      );
      if (Result.isFailure(passo)) {
        yield { tipo: "falhou", fase: estado.fase, causa: passo.failure };
        return;
      }
      if (passo.success.done === true) return;
      yield passo.success.value;
    }
  }

  return {
    buscarCursos: autenticada(contrato.tutor.buscarCursos).handler(
      async ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const sessao = fronteiras.prepararContexto(context);
        sessao.verificarSessao();
        const mascara = await executarAteOPrazo((signal) =>
          fronteiras.mascarar(context, input.consulta, signal),
        );
        sessao.verificarSessao();
        const resultado = await executarAteOPrazo((signal) =>
          sessao.buscarAulas(signal),
        );
        if (resultado.tipo === "falha") throw resultado.causa;
        const cursosPorAula = new Map(
          resultado.aulasAutorizadas.map(({ aulaId, cursoId }) => [
            aulaId,
            cursoId,
          ]),
        );
        const aulasComTrechosVisiveis = new Set(
          resultado.fontes.flatMap((fonte) =>
            fonte.tipo === "aula" ? [fonte.aulaId] : [],
          ),
        );
        const candidatas = reordenar(
          buscar(
            mascara.texto,
            resultado.fontes
              .filter((fonte) => fonte.tipo === "aula")
              .map(mascararFonteTutorMock),
          ),
          null,
        );
        const cursoIds = new Set(
          candidatas.flatMap(({ fonte }) => {
            if (fonte.tipo !== "aula") return [];
            const cursoId = cursosPorAula.get(fonte.aulaId);
            if (cursoId === undefined)
              throw new Error("Aula indexada sem autorização de curso");
            return [cursoId];
          }),
        );
        sessao.verificarSessao();
        return {
          cursoIds: [...cursoIds],
          cobertura: {
            aulasAutorizadas: cursosPorAula.size,
            aulasComTrechosVisiveis: aulasComTrechosVisiveis.size,
          },
        };
      },
    ),
    situacaoIndexacaoAula: autenticada(
      contrato.tutor.situacaoIndexacaoAula,
    ).handler(({ input, context, errors }) => {
      if (!context.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
      return fronteiras.situacaoIndexacaoAula(input);
    }),
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return fluxo(context, input, fronteiras.prepararContexto(context));
      },
    ),
    avaliarResposta: autenticada(contrato.tutor.avaliarResposta).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        for (const { respostas } of conversasDe(context).values()) {
          const posicao = respostas.findIndex(
            (item) => item.id === input.respostaId,
          );
          const resposta = respostas[posicao];
          if (resposta !== undefined) {
            respostas[posicao] = { ...resposta, avaliacao: input.avaliacao };
            return;
          }
        }
        throw errors.NAO_ENCONTRADO();
      },
    ),
    apagarConversa: autenticada(contrato.tutor.apagarConversa).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        if (!removerConversa(chaveDoTitular(context), input.conversaId))
          throw errors.NAO_ENCONTRADO();
        return { agenda: "cancelada" };
      },
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, errors, input }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return paginar(
          Array.from(conversasDe(context).values(), ({ id, respostas }) => ({
            id,
            respostas: [...respostas],
          })),
          // A conversa vale pela última resposta; só é guardada com uma.
          ({ id, respostas }) => {
            const ultima = respostas.at(-1);
            if (ultima === undefined)
              throw new Error(`A conversa ${id} foi guardada sem resposta`);
            return { instante: ultima.respondidaEm, id };
          },
          input,
        );
      },
    ),
  };
};
