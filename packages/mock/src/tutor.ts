import {
  aplicarMascaramento,
  contrato,
  conversaTutorIdSchema,
  respostaTutorIdSchema,
  type AulaId,
  type ClienteContrato,
  type ContextoAutenticado,
  type ConversaTutorId,
  type FonteTutor,
  type Jornada,
  type MensagemTutor,
  type NoTexto,
  type PacoteContratado,
  type PerguntarTutor,
  type RespostaHistoricoTutor,
  type TrechoRespostaTutor,
  type EventoDominio,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type {
  ArquivosConteudo,
  AulaCatalogo,
  Catalogo,
} from "./dados/catalogo";
import type { SaidaEventos } from "./saida";

/** Limite de uso por aluno: perguntas numa janela de uma hora. */
export const LIMITE_PERGUNTAS_POR_HORA = 20;
const JANELA_LIMITE_MS = 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;
/** Quantos trechos, no máximo, entram numa resposta. */
const MAXIMO_FONTES = 2;
/** Termos da pergunta que um trecho precisa conter para ser mantido. */
const MINIMO_TERMOS = 2;

/**
 * Regra fixa de crise, no código: sinais de risco à vida. Quando aparece,
 * o tutor não busca nada; acolhe e encaminha para o CVV.
 */
const SINAIS_DE_CRISE = [
  /suic[ií]d/i,
  /\bme matar\b/i,
  /\bquero morrer\b/i,
  /\bvontade de morrer\b/i,
  /\btirar (?:a )?minha (?:própria )?vida\b/i,
  /\bacabar com tudo\b/i,
  /\bme machucar\b/i,
  /\bn[ãa]o aguento mais viver\b/i,
  /\bsumir (?:de vez|para sempre)\b/i,
  /\bser um peso\b/i,
];

const RESPOSTA_CRISE =
  "Sinto muito que você esteja passando por isso, e obrigado por contar. Você não precisa lidar com isso sozinho. Ligue agora para o CVV no 188: a ligação é gratuita, sigilosa e funciona 24 horas por dia (também há chat em cvv.org.br). Se você corre risco imediato, ligue para o SAMU no 192 ou vá ao pronto-socorro mais próximo, e procure ficar perto de alguém de confiança. Eu não consigo chamar ajuda por você, mas posso continuar aqui.";

const RESPOSTA_SEM_BASE =
  "Não encontrei isso nas aulas do seu pacote nem nos documentos de apoio, então prefiro não responder por conta própria. Posso ajudar com dúvidas sobre os cursos que você faz.";

const PALAVRAS_VAZIAS = new Set(
  "a o as os um uma uns umas de da do das dos em no na nos nas por para pra com sem que qual quais quando como onde porque por que se e ou mas mais menos muito muita muitos muitas meu minha meus minhas seu sua seus suas eu voce voces ele ela eles elas isso isto esse essa este esta aquilo nao sim ja ate sobre entre ser ter fazer faz faço fazer posso pode podem devo deve tem tenho esta estou estao sao foi era como".split(
    " ",
  ),
);

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Radicais de cinco letras das palavras com sentido, sem repetir. */
const radicais = (texto: string): ReadonlySet<string> =>
  new Set(
    normalizar(texto)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((palavra) => palavra.length >= 4 && !PALAVRAS_VAZIAS.has(palavra))
      .map((palavra) => palavra.slice(0, 5)),
  );

interface Passagem {
  readonly fonte: FonteTutor;
  readonly aulaId: AulaId | null;
  readonly radicais: ReadonlySet<string>;
  readonly radicaisTitulo: ReadonlySet<string>;
}

const textoDoNo = (no: NoTexto): string[] => {
  switch (no.tipo) {
    case "paragrafo":
    case "titulo":
      return [no.trechos.map((trecho) => trecho.texto).join("")];
    case "lista":
      return no.itens.map((item) =>
        item.map((trecho) => trecho.texto).join(""),
      );
  }
};

/** Junta itens curtos para cada passagem ter contexto suficiente. */
const agrupar = (partes: readonly string[]) => {
  const grupos: string[] = [];
  for (const parte of partes) {
    const ultimo = grupos.at(-1);
    if (ultimo !== undefined && ultimo.length < 160) {
      grupos[grupos.length - 1] = `${ultimo} ${parte}`;
    } else {
      grupos.push(parte);
    }
  }
  return grupos;
};

const passagensDaAula = (aula: AulaCatalogo): Passagem[] => {
  const titulo = aula.resumo.titulo;
  const radicaisTitulo = radicais(titulo);
  const nova = (blocoId: string, trecho: string): Passagem => ({
    aulaId: aula.resumo.id,
    radicais: radicais(trecho),
    radicaisTitulo,
    fonte: {
      tipo: "aula",
      aulaId: aula.resumo.id,
      titulo,
      trecho,
      href: `/aulas/${aula.resumo.id}#${blocoId}`,
    },
  });
  return aula.publicada.blocos.flatMap((bloco): Passagem[] => {
    switch (bloco.tipo) {
      case "texto":
      case "aplique":
        return agrupar(bloco.conteudo.flatMap(textoDoNo)).map((trecho) =>
          nova(bloco.id, trecho),
        );
      case "reflita":
        return [nova(bloco.id, bloco.pergunta)];
      case "citacao":
        return [nova(bloco.id, `${bloco.texto} (${bloco.autoria})`)];
      case "video":
        return agrupar(aula.roteiro).map((trecho) => nova(bloco.id, trecho));
      case "imagem":
      case "material":
        return [];
    }
  });
};

/** Os documentos de apoio da #5: título, seções e parágrafos. */
const passagensDosDocumentos = (arquivos: ArquivosConteudo): Passagem[] =>
  [...arquivos.entries()]
    .filter(([caminho]) => caminho.startsWith("documentos/"))
    .flatMap(([caminho, conteudo]) => {
      const documentoId = caminho
        .replace(/^documentos\//, "")
        .replace(/\.md$/, "");
      const linhas = conteudo.replace(/\r\n/g, "\n").split("\n");
      const titulo = linhas
        .find((linha) => linha.startsWith("# "))
        ?.slice(2)
        .trim();
      if (titulo === undefined) {
        throw new Error(`Documento de apoio sem título: ${caminho}`);
      }
      const passagens: Passagem[] = [];
      let secao = titulo;
      let paragrafo: string[] = [];
      const fechar = () => {
        const texto = paragrafo.join(" ").replace(/\*\*/g, "").trim();
        paragrafo = [];
        if (texto === "") return;
        passagens.push({
          aulaId: null,
          radicais: radicais(texto),
          radicaisTitulo: radicais(`${titulo} ${secao}`),
          fonte: {
            tipo: "documento",
            documentoId,
            titulo,
            secao,
            trecho: texto,
          },
        });
      };
      for (const linha of linhas) {
        if (linha.startsWith("# ")) continue;
        if (linha.startsWith("## ")) {
          fechar();
          secao = linha.slice(3).trim();
        } else if (linha.trim() === "") {
          fechar();
        } else {
          paragrafo.push(linha.trim().replace(/^(?:-|\d+\.)\s+/, ""));
        }
      }
      fechar();
      return passagens;
    });

type TemaTutor = Extract<
  EventoDominio,
  { readonly tipo: "tutor.respondido" }
>["payload"]["tema"];

/**
 * O tema do evento: crise e recusa pelo desfecho; resposta pela fonte
 * principal, a mais relevante que ficou.
 */
const temaDaResposta = (
  desfecho: RespostaHistoricoTutor["desfecho"],
  principal: FonteTutor | undefined,
): TemaTutor => {
  switch (desfecho) {
    case "crise":
      return "crise";
    case "sem_base":
      return "sem_base";
    case "resposta":
      if (principal === undefined) {
        throw new Error("Resposta do tutor sem fonte mantida");
      }
      return principal.tipo === "aula" ? "aulas" : "documentos_de_apoio";
  }
};

const AGENDA_CANCELADA: { readonly agenda: "cancelada" } = {
  agenda: "cancelada",
};

interface ConversaEmMemoria {
  readonly id: ConversaTutorId;
  readonly expiraEm: number;
  readonly respostas: RespostaHistoricoTutor[];
}

const listaDeNomes = (nomes: readonly string[]) =>
  nomes.length <= 1
    ? nomes.join("")
    : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;

/**
 * O Tutor em memória, com o mesmo fluxo do módulo: mascarar, limite, crise,
 * busca, reordenação, decisão, resposta e gravação. Cada etapa emite a
 * própria mensagem a partir do que aconteceu nela. A resposta é montada
 * só com os trechos mantidos, citando cada fonte. O pacote e a retenção da
 * empresa vêm da rota pública de Empresas, lida a cada pergunta.
 */
export const criarMockTutor = (
  { autenticada }: Definidores,
  dependencias: {
    readonly catalogo: Catalogo;
    readonly arquivos: ArquivosConteudo;
    readonly empresas: Pick<ClienteContrato["empresas"], "configuracao">;
    readonly saida: SaidaEventos;
  },
) => {
  const { catalogo, empresas, saida } = dependencias;
  const documentos = passagensDosDocumentos(dependencias.arquivos);
  const aulasIndexadas = new Map(
    [...catalogo.aulas.values()].map((aula) => [
      aula.resumo.id,
      passagensDaAula(aula),
    ]),
  );
  const conversasPorAluno = new Map<
    string,
    Map<ConversaTutorId, ConversaEmMemoria>
  >();
  const perguntasPorAluno = new Map<string, number[]>();

  const chave = (contexto: ContextoAutenticado) =>
    `${contexto.empresaId}/${contexto.usuarioId}`;

  /** Conversa vencida deixa de existir na leitura, sem varredura. */
  const conversasDe = (contexto: ContextoAutenticado) => {
    const existentes = conversasPorAluno.get(chave(contexto));
    if (existentes === undefined) {
      const novas = new Map<ConversaTutorId, ConversaEmMemoria>();
      conversasPorAluno.set(chave(contexto), novas);
      return novas;
    }
    const agora = Date.now();
    for (const [id, conversa] of existentes) {
      if (conversa.expiraEm <= agora) existentes.delete(id);
    }
    return existentes;
  };

  /** Só o que a empresa contratou entra na busca, como a RLS faria. */
  const indiceDa = (pacote: PacoteContratado) => {
    const cursos = [...catalogo.cursos.values()].filter(
      (curso) =>
        pacote.jornadas.includes(curso.base.jornadaId) ||
        pacote.cursos.includes(curso.base.id),
    );
    const jornadas = catalogo.jornadas.filter((jornada) =>
      cursos.some((curso) => curso.base.jornadaId === jornada.id),
    );
    const passagens = cursos.flatMap((curso) =>
      curso.aulas.flatMap((aula) => {
        const indexadas = aulasIndexadas.get(aula.resumo.id);
        if (indexadas === undefined) {
          throw new Error(`Aula ${aula.resumo.id} sem índice do tutor`);
        }
        return indexadas;
      }),
    );
    return { jornadas, passagens: [...passagens, ...documentos] };
  };

  async function* fluxo(
    contexto: ContextoAutenticado,
    entrada: PerguntarTutor,
  ): AsyncGenerator<MensagemTutor> {
    const inicio = Date.now();
    const { pacote, retencao } = await empresas.configuracao();
    const conversas = conversasDe(contexto);
    const conversaExistente =
      entrada.conversaId === null ? null : conversas.get(entrada.conversaId);
    if (conversaExistente === undefined) {
      yield {
        tipo: "falhou",
        fase: "gravacao",
        causa: "conversa_nao_encontrada",
      };
      return;
    }

    // 1. Mascarar: o texto chega mascarado do aparelho e passa de novo aqui.
    const mascara = aplicarMascaramento(entrada.texto);
    const pergunta = mascara.saida.texto;
    const protegidos = mascara.saida.tiposMascarados.length;
    yield {
      tipo: "etapa",
      fase: "mascara",
      mensagem:
        protegidos === 0
          ? "Conferi a pergunta: nenhum dado pessoal novo para proteger."
          : `Protegi ${protegidos === 1 ? "um dado pessoal" : `${protegidos} tipos de dado pessoal`} antes de seguir.`,
    };

    // 2. Limite de uso por aluno, numa janela de uma hora.
    const registradas = perguntasPorAluno.get(chave(contexto));
    const anteriores =
      registradas === undefined
        ? []
        : registradas.filter((quando) => inicio - quando < JANELA_LIMITE_MS);
    if (anteriores.length >= LIMITE_PERGUNTAS_POR_HORA) {
      perguntasPorAluno.set(chave(contexto), anteriores);
      yield { tipo: "falhou", fase: "limite", causa: "limite_de_uso" };
      return;
    }
    const usadas = [...anteriores, inicio];
    perguntasPorAluno.set(chave(contexto), usadas);
    yield {
      tipo: "etapa",
      fase: "limite",
      mensagem: `Pergunta ${usadas.length} de ${LIMITE_PERGUNTAS_POR_HORA} nesta hora.`,
    };

    const gravar = (
      desfecho: RespostaHistoricoTutor["desfecho"],
      trechos: readonly TrechoRespostaTutor[],
    ): MensagemTutor => {
      const [principal] = trechos.flatMap((trecho) => trecho.fontes);
      const conversa: ConversaEmMemoria =
        conversaExistente === null
          ? {
              id: conversaTutorIdSchema.parse(crypto.randomUUID()),
              expiraEm: Date.now() + retencao.conversasTutorDias * DIA_MS,
              respostas: [],
            }
          : conversaExistente;
      const id = respostaTutorIdSchema.parse(crypto.randomUUID());
      conversa.respostas.push({
        id,
        pergunta,
        trechos,
        desfecho,
        respondidaEm: new Date().toISOString(),
        avaliacao: null,
      });
      conversas.set(conversa.id, conversa);
      const teveFonte = trechos.some((trecho) => trecho.fontes.length > 0);
      saida.registrar(contexto.empresaId, new Date(), {
        tipo: "tutor.respondido",
        payload: {
          tema: temaDaResposta(desfecho, principal),
          teveFonte,
          latenciaMs: Date.now() - inicio,
        },
      });
      return {
        tipo: "concluida",
        conversaId: conversa.id,
        respostaId: id,
        desfecho,
      };
    };

    // 3. Crise: regra fixa, antes de qualquer busca.
    if (SINAIS_DE_CRISE.some((sinal) => sinal.test(pergunta))) {
      yield {
        tipo: "etapa",
        fase: "crise",
        mensagem:
          "Percebi sinais de sofrimento intenso. Não vou buscar nas aulas agora.",
      };
      const trecho: TrechoRespostaTutor = { texto: RESPOSTA_CRISE, fontes: [] };
      yield { tipo: "trecho", trecho };
      yield {
        tipo: "etapa",
        fase: "gravacao",
        mensagem: "Guardei a conversa.",
      };
      yield gravar("crise", [trecho]);
      return;
    }

    // 4. Buscar só no que a empresa liberou.
    const indice = indiceDa(pacote);
    yield {
      tipo: "etapa",
      fase: "busca",
      mensagem: `Procurando nas aulas ${indice.jornadas.length === 1 ? "da jornada" : "das jornadas"} ${listaDeNomes(indice.jornadas.map((jornada: Jornada) => jornada.nome))} e nos documentos de apoio.`,
    };
    const termos = radicais(pergunta);
    const pontuadas = indice.passagens
      .map((passagem) => {
        const acertos = [...termos].filter((termo) =>
          passagem.radicais.has(termo),
        ).length;
        const noTitulo = [...termos].filter((termo) =>
          passagem.radicaisTitulo.has(termo),
        ).length;
        const daAulaAberta =
          entrada.aulaId !== null && passagem.aulaId === entrada.aulaId ? 1 : 0;
        return {
          passagem,
          acertos,
          pontos: acertos * 2 + noTitulo + (acertos > 0 ? daAulaAberta : 0),
        };
      })
      .filter((item) => item.acertos > 0);

    // 5. Reordenar pela relevância.
    pontuadas.sort((a, b) => b.pontos - a.pontos);
    const [melhor] = pontuadas;
    yield {
      tipo: "etapa",
      fase: "reranqueamento",
      mensagem:
        melhor === undefined
          ? "A busca não achou nenhum trecho com esses termos."
          : `Achei ${pontuadas.length === 1 ? "um trecho" : `${pontuadas.length} trechos`}; o mais próximo está em «${melhor.passagem.fonte.titulo}».`,
    };

    // 6. Decidir: manter só o que cobre a pergunta tanto quanto o melhor
    // trecho, sem repetir a fonte.
    const exigidos =
      melhor === undefined
        ? termos.size
        : Math.max(Math.min(MINIMO_TERMOS, termos.size), melhor.acertos);
    const mantidas: typeof pontuadas = [];
    for (const item of pontuadas) {
      if (item.acertos < exigidos) continue;
      if (
        mantidas.some(
          (outro) => outro.passagem.fonte.titulo === item.passagem.fonte.titulo,
        )
      ) {
        continue;
      }
      mantidas.push(item);
      if (mantidas.length === MAXIMO_FONTES) break;
    }
    yield {
      tipo: "etapa",
      fase: "decisao",
      mensagem:
        mantidas.length === 0
          ? "Nada do que encontrei responde a pergunta."
          : `Usando ${listaDeNomes(mantidas.map((item) => `«${item.passagem.fonte.titulo}»`))}.`,
    };

    // 7. Recusar por regra ou responder só com o que foi mantido.
    if (mantidas.length === 0) {
      const trecho: TrechoRespostaTutor = {
        texto: RESPOSTA_SEM_BASE,
        fontes: [],
      };
      yield { tipo: "trecho", trecho };
      yield {
        tipo: "etapa",
        fase: "gravacao",
        mensagem: "Guardei a conversa.",
      };
      yield gravar("sem_base", [trecho]);
      return;
    }
    const trechos = mantidas.map(({ passagem }): TrechoRespostaTutor => {
      const { fonte } = passagem;
      const abertura =
        fonte.tipo === "aula"
          ? `Na aula «${fonte.titulo}»:`
          : `No documento «${fonte.titulo}», em «${fonte.secao}»:`;
      return { texto: `${abertura} ${fonte.trecho}`, fontes: [fonte] };
    });
    for (const trecho of trechos) yield { tipo: "trecho", trecho };

    // 8. Gravar a conversa com a retenção da empresa.
    yield { tipo: "etapa", fase: "gravacao", mensagem: "Guardei a conversa." };
    yield gravar("resposta", trechos);
  }

  const exigirAluno = (contexto: ContextoAutenticado, erro: () => Error) => {
    if (!contexto.papeis.includes("aluno")) throw erro();
  };

  const rotas = contrato.tutor;
  return {
    perguntar: autenticada(rotas.perguntar).handler(
      ({ input, context, errors }) => {
        exigirAluno(context, errors.SEM_PERMISSAO);
        return fluxo(context, input);
      },
    ),
    avaliarResposta: autenticada(rotas.avaliarResposta).handler(
      ({ input, context, errors }) => {
        exigirAluno(context, errors.SEM_PERMISSAO);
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
    apagarConversa: autenticada(rotas.apagarConversa).handler(
      ({ input, context, errors }) => {
        exigirAluno(context, errors.SEM_PERMISSAO);
        conversasDe(context).delete(input.conversaId);
        return AGENDA_CANCELADA;
      },
    ),
    historico: autenticada(rotas.historico).handler(({ context, errors }) => {
      exigirAluno(context, errors.SEM_PERMISSAO);
      return [...conversasDe(context).values()]
        .map(({ id, respostas }) => ({ id, respostas: [...respostas] }))
        .sort((a, b) => {
          const ultima = (conversa: typeof a) => conversa.respostas.at(-1);
          const deA = ultima(a);
          const deB = ultima(b);
          if (deA === undefined || deB === undefined) return 0;
          return deB.respondidaEm.localeCompare(deA.respondidaEm);
        });
    }),
  };
};
