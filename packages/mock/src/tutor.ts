import type { SaidaEventos } from "./saida";
import {
  contrato,
  conversaTutorIdSchema,
  respostaTutorIdSchema,
  type ContextoAutenticado,
  type ConversaTutorId,
  type FonteTutor,
  type MensagemTutor,
  type PerguntarTutor,
  type RespostaHistoricoTutor,
  type TrechoRespostaTutor,
  type EventoDominio,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import type { criarDefinidores } from "./contexto";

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
  readonly fontesDisponiveis: (
    contexto: ContextoAutenticado,
    signal: AbortSignal,
  ) => Promise<readonly FonteTutor[]>;
  readonly retencaoMs: (
    contexto: ContextoAutenticado,
  ) => number | Promise<number>;
  readonly publicar: (
    empresaId: ContextoAutenticado["empresaId"],
    ocorridoEm: Date,
    payload: EventoRespondido["payload"],
  ) => void;
}

interface ConversaEmMemoria {
  readonly id: ConversaTutorId;
  readonly expiraEm: number;
  readonly respostas: RespostaHistoricoTutor[];
}

const limitePorHora = 20;
const janelaMs = 60 * 60 * 1_000;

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
  try {
    return await Promise.race([executar(signal), prazo]);
  } finally {
    signal.removeEventListener("abort", aoExpirar);
  }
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

const textoSemBase =
  "Não encontrei base nas aulas do seu pacote nem nos documentos de apoio para responder a essa pergunta.";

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
  const historicos = new Map<string, Map<ConversaTutorId, ConversaEmMemoria>>();
  const perguntasPorTitular = new Map<string, readonly number[]>();
  fronteiras.ouvir((evento) => {
    if (evento.tipo !== "privacidade.exclusao_solicitada") return;
    const chave = JSON.stringify([evento.empresa, evento.payload.usuarioId]);
    historicos.delete(chave);
    perguntasPorTitular.delete(chave);
  });

  const conversasDe = (contexto: ContextoAutenticado) => {
    const chave = chaveDoTitular(contexto);
    const existentes = historicos.get(chave);
    if (existentes === undefined) {
      const novas = new Map<ConversaTutorId, ConversaEmMemoria>();
      historicos.set(chave, novas);
      return novas;
    }
    const agora = Date.now();
    for (const [id, conversa] of existentes) {
      if (conversa.expiraEm <= agora) existentes.delete(id);
    }
    return existentes;
  };

  async function* fluxo(
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
  ): AsyncGenerator<MensagemTutor> {
    let fase: Fase = "gravacao";
    const inicio = Date.now();
    try {
      const conversas = conversasDe(contexto);
      const conversaId = entrada.conversaId;
      if (conversaId !== null && !conversas.has(conversaId)) {
        yield { tipo: "falhou", fase, causa: "conversa_nao_encontrada" };
        return;
      }

      fase = "mascara";
      const mascara = await executarAteOPrazo((signal) =>
        fronteiras.mascarar(contexto, entrada.texto, signal),
      );
      yield {
        tipo: "etapa",
        fase,
        mensagem: mascara.houveMascara
          ? "Protegi dados pessoais antes de seguir."
          : "Conferi a pergunta: nenhum dado pessoal novo para proteger.",
      };

      fase = "limite";
      const chave = chaveDoTitular(contexto);
      const agora = Date.now();
      const registradas = perguntasPorTitular.get(chave);
      const naJanela =
        registradas === undefined
          ? []
          : registradas.filter((quando) => agora - quando < janelaMs);
      // A vaga mais antiga da janela é a próxima a abrir.
      const renovaEm = (contadas: readonly number[]) =>
        new Date(Math.min(...contadas) + janelaMs).toISOString();
      if (naJanela.length >= limitePorHora) {
        yield {
          tipo: "uso",
          usadas: naJanela.length,
          limite: limitePorHora,
          renovaEm: renovaEm(naJanela),
        };
        yield { tipo: "falhou", fase, causa: "limite_de_uso" };
        return;
      }
      const contadas = [...naJanela, agora];
      perguntasPorTitular.set(chave, contadas);
      yield {
        tipo: "etapa",
        fase,
        mensagem: `Pergunta ${contadas.length} de ${limitePorHora} na última hora.`,
      };
      yield {
        tipo: "uso",
        usadas: contadas.length,
        limite: limitePorHora,
        renovaEm: renovaEm(contadas),
      };

      fase = "crise";
      let desfecho: Desfecho;
      let fonte: FonteTutor | undefined;
      if (
        sinaisDeCrise.some((sinal) => sinal.test(normalizar(mascara.texto)))
      ) {
        yield {
          tipo: "etapa",
          fase,
          mensagem:
            "Não vou buscar nas aulas: primeiro vêm as opções de ajuda.",
        };
        desfecho = "crise";
      } else {
        fase = "busca";
        const fontes = await executarAteOPrazo((signal) =>
          fronteiras.fontesDisponiveis(contexto, signal),
        );
        const candidatas = buscar(mascara.texto, fontes);
        yield {
          tipo: "etapa",
          fase,
          mensagem:
            candidatas.length === 0
              ? "Não encontrei trechos relacionados nas fontes liberadas."
              : `Encontrei ${candidatas.length} trechos nas fontes liberadas.`,
        };
        if (candidatas.length > 0) {
          fase = "reranqueamento";
          const ordenadas = reordenar(candidatas, entrada.aulaId);
          yield {
            tipo: "etapa",
            fase,
            mensagem: "Ordenei os trechos relacionados.",
          };
          fase = "decisao";
          fonte = decidir(mascara.texto, ordenadas);
          yield {
            tipo: "etapa",
            fase,
            mensagem:
              fonte === undefined
                ? "Nenhum trecho sustenta uma resposta dentro do escopo."
                : `A fonte selecionada foi: ${fonte.titulo}.`,
          };
        }
        desfecho = fonte === undefined ? "sem_base" : "resposta";
      }
      if (fonte !== undefined) {
        fase = "resposta";
        yield {
          tipo: "etapa",
          fase,
          mensagem: "Separei o trecho da fonte selecionada.",
        };
      }
      const trecho: TrechoRespostaTutor =
        fonte === undefined
          ? {
              texto: desfecho === "crise" ? textoDeCrise : textoSemBase,
              fontes: [],
            }
          : { texto: fonte.trecho, fontes: [fonte] };
      yield { tipo: "trecho", trecho };
      fase = "gravacao";
      yield {
        tipo: "etapa",
        fase,
        mensagem: "Gravando a resposta no seu histórico.",
      };

      const gravadaEm = new Date();
      const conversa =
        conversaId === null
          ? {
              id: conversaTutorIdSchema.parse(crypto.randomUUID()),
              expiraEm:
                gravadaEm.getTime() + (await fronteiras.retencaoMs(contexto)),
              respostas: [],
            }
          : conversasDe(contexto).get(conversaId);
      if (conversa === undefined) {
        yield { tipo: "falhou", fase, causa: "conversa_nao_encontrada" };
        return;
      }
      const id = respostaTutorIdSchema.parse(crypto.randomUUID());
      const temaRespondido = tema(desfecho, fonte);
      conversa.respostas.push({
        id,
        pergunta: mascara.texto,
        desfecho,
        trechos: [trecho],
        respondidaEm: gravadaEm.toISOString(),
        avaliacao: null,
      });
      if (conversaId === null) conversas.set(conversa.id, conversa);
      try {
        fronteiras.publicar(contexto.empresaId, gravadaEm, {
          tema: temaRespondido,
          teveFonte: fonte !== undefined,
          latenciaMs: gravadaEm.getTime() - inicio,
        });
      } catch (causa) {
        if (causa instanceof Error)
          console.error(
            "Falha ao notificar resposta do Tutor mock:",
            causa.name,
          );
        yield { tipo: "notificacao_falhou" };
      }
      yield {
        tipo: "concluida",
        conversaId: conversa.id,
        respostaId: id,
        desfecho,
      };
    } catch (causa) {
      yield {
        tipo: "falhou",
        fase,
        causa:
          causa instanceof PrazoMockTutor
            ? "prazo"
            : fase === "mascara"
              ? "privacidade_indisponivel"
              : "servico_indisponivel",
      };
    }
  }

  return {
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return fluxo(context, input);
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
        const conversas = historicos.get(chaveDoTitular(context));
        if (conversas !== undefined) conversas.delete(input.conversaId);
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
