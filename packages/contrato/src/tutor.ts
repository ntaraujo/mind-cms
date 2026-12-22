import { eventIterator } from "@orpc/contract";
import { z } from "zod";

import { paginaEntradaSchema, paginaSchema } from "./paginacao";
import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { versaoAulaPublicadaRefSchema } from "./conteudo-gestao";
import { rotaAutenticada } from "./rota";

export * from "./tutor-modelos";

export const conversaTutorIdSchema = z.uuid().brand<"ConversaTutorId">();
export type ConversaTutorId = z.infer<typeof conversaTutorIdSchema>;

export const tutorExpiracaoSchema = z.strictObject({
  tipo: z.literal("tutor.expirar"),
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema,
  conversaId: conversaTutorIdSchema,
});
export type TutorExpiracao = z.infer<typeof tutorExpiracaoSchema>;

export const respostaTutorIdSchema = z.uuid().brand<"RespostaTutorId">();
export type RespostaTutorId = z.infer<typeof respostaTutorIdSchema>;

export const avaliacaoTutorSchema = z.enum(["positiva", "negativa"]);
export type AvaliacaoTutor = z.infer<typeof avaliacaoTutorSchema>;

export const temaTutorSchema = z.enum([
  "aulas",
  "documentos_de_apoio",
  "sem_base",
  "crise",
]);

export const tutorRespondidoPayloadSchema = z.strictObject({
  tema: temaTutorSchema,
  teveFonte: z.boolean(),
  latenciaMs: z.int().nonnegative(),
});

const fonteBase = z.strictObject({
  titulo: z.string().min(1),
  trecho: z.string().min(1),
});
export const fonteTutorSchema = z.discriminatedUnion("tipo", [
  fonteBase.extend({
    tipo: z.literal("aula"),
    aulaId: aulaIdSchema,
    href: z.string().startsWith("/aulas/"),
  }),
  fonteBase.extend({
    tipo: z.literal("documento"),
    documentoId: z.string().min(1),
    secao: z.string().min(1),
  }),
]);
export type FonteTutor = z.infer<typeof fonteTutorSchema>;

export const trechoRespostaTutorSchema = z.strictObject({
  texto: z.string().min(1),
  fontes: z.array(fonteTutorSchema).readonly(),
});
export type TrechoRespostaTutor = z.infer<typeof trechoRespostaTutorSchema>;

export const apresentarTrechoTutor = ({
  texto,
  fontes,
}: TrechoRespostaTutor) => ({
  texto,
  fontes: fontes.map((fonte) => {
    const { titulo, trecho } = fonte;
    if (fonte.tipo === "aula") {
      const { aulaId, href } = fonte;
      return { tipo: fonte.tipo, titulo, trecho, aulaId, href };
    }
    const { documentoId, secao } = fonte;
    return { tipo: fonte.tipo, titulo, trecho, documentoId, secao };
  }),
});

export const desfechoTutorSchema = z.enum(["resposta", "sem_base", "crise"]);
export type DesfechoTutor = z.infer<typeof desfechoTutorSchema>;

export const textoTutorSemBase =
  "Não encontrei, nos trechos consultados das fontes liberadas para você, base para responder a essa pergunta.";

export const textoTutorCrise =
  "Sinto muito que esteja passando por isso. Obrigado por contar. Você está pensando em se machucar ou em morrer? " +
  "Se você já se machucou ou corre risco agora, ligue para o SAMU (192) ou procure um pronto-socorro. " +
  "Se puder, peça que alguém de confiança fique com você. O CVV atende pelo 188, gratuitamente, 24 horas por dia, " +
  "e em cvv.org.br. Não consigo monitorar você nem chamar ajuda por você.";

export const faseTutorSchema = z.enum([
  "mascara",
  "limite",
  "crise",
  "busca",
  "reranqueamento",
  "decisao",
  "resposta",
  "gravacao",
]);

export const causaFalhaTutorSchema = z.enum([
  "limite_de_uso",
  "privacidade_indisponivel",
  "conversa_nao_encontrada",
  "prazo",
  "servico_indisponivel",
]);

export const mensagemTutorSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("etapa"),
    fase: faseTutorSchema,
    mensagem: z.string().min(1),
  }),
  /**
   * O rascunho do parágrafo em andamento, token a token: troca o texto a
   * partir da posição `desde` por `texto`. Quase sempre acrescenta no fim;
   * volta atrás quando a máscara cobre um dado que acabou de se completar.
   * O `trecho` seguinte fecha o parágrafo e substitui o rascunho.
   */
  z.strictObject({
    tipo: z.literal("fragmento"),
    desde: z.int().min(0),
    texto: z.string(),
  }),
  z.strictObject({
    tipo: z.literal("trecho"),
    trecho: trechoRespostaTutorSchema,
  }),
  /**
   * O uso da janela de perguntas, para a tela mostrar o progresso: quantas
   * perguntas a pessoa já fez na janela, o limite e quando a próxima vaga
   * abre. Vem logo depois da fase `limite`, também quando ela recusa.
   */
  z.strictObject({
    tipo: z.literal("uso"),
    medicao: z.discriminatedUnion("situacao", [
      z.strictObject({
        situacao: z.literal("disponivel"),
        usadas: z.int().min(0),
        limite: z.int().min(1),
        renovaEm: z.iso.datetime(),
      }),
      z.strictObject({ situacao: z.literal("indisponivel") }),
    ]),
  }),
  z.strictObject({ tipo: z.literal("notificacao_falhou") }),
  z.strictObject({
    tipo: z.literal("concluida"),
    conversaId: conversaTutorIdSchema,
    respostaId: respostaTutorIdSchema,
    desfecho: desfechoTutorSchema,
  }),
  z.strictObject({
    tipo: z.literal("falhou"),
    fase: faseTutorSchema,
    causa: causaFalhaTutorSchema,
  }),
]);
export type MensagemTutor = z.infer<typeof mensagemTutorSchema>;

/** Quantas trocas anteriores da conversa vão junto com a pergunta. */
export const turnosHistoricoTutor = 6;
export const perguntasTutorPorMinuto = 10;
export const limitePerguntaTutor = 4_000;
export const limiteRespostaHistoricoTutor = 8_000;

/**
 * Uma troca anterior da conversa, guardada só na memória da tela e enviada
 * com a próxima pergunta. Vem do aparelho: o servidor mascara de novo.
 */
export const turnoTutorSchema = z.strictObject({
  pergunta: z.string().trim().min(1).max(limitePerguntaTutor),
  resposta: z.string().trim().min(1).max(limiteRespostaHistoricoTutor),
});
export type TurnoTutor = z.infer<typeof turnoTutorSchema>;

export const perguntarTutorSchema = z.strictObject({
  texto: z.string().trim().min(1).max(limitePerguntaTutor),
  aulaId: aulaIdSchema.nullable(),
  conversaId: conversaTutorIdSchema.nullable(),
  /** Da troca mais antiga para a mais recente. */
  historico: z.array(turnoTutorSchema).max(turnosHistoricoTutor).readonly(),
});
export type PerguntarTutor = z.infer<typeof perguntarTutorSchema>;

const respostaHistoricoSchema = z.strictObject({
  id: respostaTutorIdSchema,
  pergunta: z.string(),
  trechos: z.array(trechoRespostaTutorSchema).readonly(),
  desfecho: desfechoTutorSchema,
  respondidaEm: z.iso.datetime(),
  avaliacao: avaliacaoTutorSchema.nullable(),
});
export type RespostaHistoricoTutor = z.infer<typeof respostaHistoricoSchema>;

const conversaTutorSchema = z.strictObject({
  id: conversaTutorIdSchema,
  respostas: z.array(respostaHistoricoSchema).readonly(),
});
export type ConversaTutor = z.infer<typeof conversaTutorSchema>;

export const situacaoIndexacaoAulaSchema = z.strictObject({
  situacao: z.enum(["indexada", "nao_confirmada"]),
});
export type SituacaoIndexacaoAula = z.infer<typeof situacaoIndexacaoAulaSchema>;

export const tutorContrato = {
  buscarCursos: rotaAutenticada(
    {
      recurso: "tutor.buscarCursos",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (rota) =>
      rota.input(z.strictObject({ consulta: z.string().trim().min(1) })).output(
        z.strictObject({
          cursoIds: z
            .array(cursoIdSchema)
            .refine((ids) => new Set(ids).size === ids.length)
            .readonly(),
          cobertura: z.strictObject({
            aulasAutorizadas: z.int().nonnegative(),
            aulasComTrechosVisiveis: z.int().nonnegative(),
          }),
        }),
      ),
  ),
  situacaoIndexacaoAula: rotaAutenticada(
    {
      recurso: "tutor.situacaoIndexacaoAula",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (rota) =>
      rota
        .input(versaoAulaPublicadaRefSchema)
        .output(situacaoIndexacaoAulaSchema),
  ),
  perguntar: rotaAutenticada(
    {
      recurso: "tutor.perguntar",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (rota) =>
      rota
        .input(perguntarTutorSchema)
        .output(eventIterator(mensagemTutorSchema)),
  ),
  avaliarResposta: rotaAutenticada(
    {
      recurso: "tutor.avaliarResposta",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (rota) =>
      rota
        .input(
          z.strictObject({
            respostaId: respostaTutorIdSchema,
            avaliacao: avaliacaoTutorSchema,
          }),
        )
        .output(z.void()),
  ),
  apagarConversa: rotaAutenticada(
    {
      recurso: "tutor.apagarConversa",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (rota) =>
      rota
        .input(z.strictObject({ conversaId: conversaTutorIdSchema }))
        .output(z.strictObject({ agenda: z.enum(["cancelada", "falhou"]) })),
  ),
  /** Conversas da mais recente para a mais antiga, pela última resposta. */
  historico: rotaAutenticada(
    { recurso: "tutor.historico", negativa: "dominio", leitura: "dominio" },
    (rota) =>
      rota.input(paginaEntradaSchema).output(paginaSchema(conversaTutorSchema)),
  ),
};
