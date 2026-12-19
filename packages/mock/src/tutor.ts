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
} from "@mind/contrato";

import type { criarDefinidores } from "./contexto";

export interface FronteirasTutorMock {
  /** Usa o adaptador de privacidade do ambiente, sem substituir texto cru por conta própria. */
  readonly mascarar: (
    contexto: ContextoAutenticado,
    texto: string,
    signal: AbortSignal,
  ) => Promise<{ readonly texto: string; readonly houveMascara: boolean }>;
  /** O mock de catálogo entrega somente fontes fictícias liberadas no contexto. */
  readonly fontesDisponiveis: (
    contexto: ContextoAutenticado,
    signal: AbortSignal,
  ) => Promise<readonly FonteTutor[]>;
  readonly retencaoMs: (contexto: ContextoAutenticado) => number;
}

interface ConversaEmMemoria {
  readonly id: ConversaTutorId;
  readonly expiraEm: number;
  readonly respostas: RespostaHistoricoTutor[];
}

class PrazoMockTutor extends Error {}

const executarAteOPrazo = async <A>(
  executar: (signal: AbortSignal) => Promise<A>,
) => {
  const signal = AbortSignal.timeout(8_000);
  const prazo = new Promise<never>((_, rejeitar) => {
    signal.addEventListener(
      "abort",
      () => rejeitar(new PrazoMockTutor("Prazo do mock do Tutor esgotado")),
      { once: true },
    );
  });
  return Promise.race([executar(signal), prazo]);
};

const termos = (texto: string) =>
  new Set(
    texto
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .split(/\W+/)
      .filter((item) => item.length >= 5),
  );

const localizarFonte = (
  entrada: PerguntarTutor,
  fontes: readonly FonteTutor[],
) => {
  const pergunta = termos(entrada.texto);
  let melhor: FonteTutor | undefined;
  let relevancia = 1;
  for (const fonte of fontes) {
    const acertos = [...termos(`${fonte.titulo} ${fonte.trecho}`)].filter(
      (item) => pergunta.has(item),
    );
    const mesmaAula = fonte.tipo === "aula" && fonte.aulaId === entrada.aulaId;
    const pontos = acertos.length + (mesmaAula && acertos.length > 0 ? 1 : 0);
    if (pontos > relevancia) {
      melhor = fonte;
      relevancia = pontos;
    }
  }
  return melhor;
};

export const criarRotasTutorMock = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  fronteiras: FronteirasTutorMock,
) => {
  const historicos = new Map<string, Map<ConversaTutorId, ConversaEmMemoria>>();

  const conversasDe = (contexto: ContextoAutenticado) => {
    const chave = JSON.stringify([contexto.empresaId, contexto.usuarioId]);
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
    let etapa: Extract<MensagemTutor, { tipo: "falhou" }>["fase"] = "mascara";
    try {
      const mascara = await executarAteOPrazo((signal) =>
        fronteiras.mascarar(contexto, entrada.texto, signal),
      );
      yield {
        tipo: "etapa",
        fase: "mascara",
        mensagem: mascara.houveMascara
          ? "Protegi dados pessoais antes de enviar ao tutor."
          : "Concluí a verificação de dados pessoais.",
      };
      etapa = "busca";
      const fontes = await executarAteOPrazo((signal) =>
        fronteiras.fontesDisponiveis(contexto, signal),
      );
      const fonte = localizarFonte(
        { ...entrada, texto: mascara.texto },
        fontes,
      );
      yield {
        tipo: "etapa",
        fase: "busca",
        mensagem:
          fonte === undefined
            ? "A busca no catálogo de demonstração não encontrou base."
            : `Encontrei a fonte de demonstração ${fonte.titulo}.`,
      };
      etapa = "resposta";
      const desfecho = fonte === undefined ? "sem_base" : "resposta";
      const trecho: TrechoRespostaTutor =
        fonte === undefined
          ? {
              texto:
                "Não encontrei base nas aulas nem nos documentos de apoio.",
              fontes: [],
            }
          : { texto: fonte.trecho, fontes: [fonte] };
      yield { tipo: "trecho", trecho };
      etapa = "gravacao";
      const conversas = conversasDe(contexto);
      const { conversaId } = entrada;
      const conversa =
        conversaId === null
          ? {
              id: conversaTutorIdSchema.parse(crypto.randomUUID()),
              expiraEm: Date.now() + fronteiras.retencaoMs(contexto),
              respostas: [],
            }
          : conversas.get(conversaId);
      if (conversa === undefined) {
        yield { tipo: "falhou", fase: etapa, causa: "conversa_nao_encontrada" };
        return;
      }
      const id = respostaTutorIdSchema.parse(crypto.randomUUID());
      conversa.respostas.push({
        id,
        pergunta: mascara.texto,
        desfecho,
        trechos: [trecho],
        respondidaEm: new Date().toISOString(),
        avaliacao: null,
      });
      if (conversaId === null) conversas.set(conversa.id, conversa);
      yield {
        tipo: "concluida",
        conversaId: conversa.id,
        respostaId: id,
        desfecho,
      };
    } catch (causa) {
      yield {
        tipo: "falhou",
        fase: etapa,
        causa:
          causa instanceof PrazoMockTutor
            ? "prazo"
            : etapa === "mascara"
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
        conversasDe(context).delete(input.conversaId);
        return { agenda: "cancelada" as const };
      },
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Array.from(
          conversasDe(context).values(),
          ({ id, respostas }) => ({ id, respostas: [...respostas] }),
        );
      },
    ),
  };
};
