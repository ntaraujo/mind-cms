import { z } from "zod";

import type { EmpresaId, EventoDominioId, UsuarioId } from "./ids";

/** Partição dos dados, não uma sessão ou autorização do aluno. */
export interface AlvoProgresso {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
}

/** Origem do fato no canal interno, nunca sessão ou ator de navegador. */
export interface AtuacaoPresencaProgresso {
  readonly ator: {
    readonly servico: "eventos-ao-vivo";
    readonly recebimentoId: EventoDominioId;
  };
  readonly alvo: AlvoProgresso;
}

import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  reflexaoIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada, rotaPublica } from "./rota";
import { finalidadeTemasReflexao, type Consentimento } from "./privacidade";
import type { TemaDesafio } from "./recomendacao";

export const consentiuTemasReflexao = (
  consentimentosVigentes: readonly Consentimento[],
): boolean =>
  consentimentosVigentes.some(
    (registro) =>
      registro.finalidade === finalidadeTemasReflexao &&
      registro.decisao === "concedido",
  );

/** Regra lexical local de Progresso para a taxonomia já usada no produto.
 * A composição só chama após o mascaramento e autorização específica.
 * Sem correspondência, não há tema; se empatar, vale a ordem documentada.
 */
const sinaisPorTema: readonly [TemaDesafio, readonly string[]][] = [
  [
    "pressao-e-decisao",
    ["decid", "decis", "pressa", "prazo", "urgen", "escolh", "incert"],
  ],
  [
    "foco-e-energia",
    [
      "foco",
      "focar",
      "distra",
      "interr",
      "cansa",
      "energi",
      "burno",
      "esgot",
      "sobrec",
      "ansie",
      "reuni",
    ],
  ],
  [
    "sentido-no-trabalho",
    ["sentid", "propo", "motiv", "signif", "desan", "valor"],
  ],
  [
    "conversas-e-conflito",
    ["conver", "confli", "discor", "dific", "brig", "tensa"],
  ],
  [
    "time-e-confianca",
    ["time", "equip", "confi", "segur", "lider", "feedb", "colab"],
  ],
];

const palavras = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((palavra) => palavra.length >= 4);

/** Encaixa a resposta aberta (já mascarada) num tema da lista, ou em nenhum. */
export const classificarTemaReflexao = (
  textoMascarado: string,
): TemaDesafio | null => {
  const termos = palavras(textoMascarado);
  let melhor: TemaDesafio | null = null;
  let maiorContagem = 0;
  for (const [tema, sinais] of sinaisPorTema) {
    const contagem = termos.filter((termo) =>
      sinais.some((sinal) => termo.startsWith(sinal)),
    ).length;
    if (contagem > maiorContagem) {
      melhor = tema;
      maiorContagem = contagem;
    }
  }
  return melhor;
};

export const situacaoAulaSchema = z.enum([
  "nao_iniciada",
  "em_andamento",
  "concluida",
]);
export type SituacaoAula = z.infer<typeof situacaoAulaSchema>;

const fracaoSchema = z.number().min(0).max(1);

/**
 * Aula de texto conclui pela ação do aluno. Aula de vídeo conclui sozinha
 * quando a parte assistida (trechos únicos) alcança `fracaoParaConcluir`.
 * Aula ao vivo conclui pela presença registrada no evento.
 */
export const progressoAulaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("texto"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
  }),
  z.strictObject({
    tipo: z.literal("video"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
    posicaoSegundos: z.number().nonnegative(),
    fracaoAssistida: fracaoSchema,
    fracaoParaConcluir: fracaoSchema,
  }),
  z.strictObject({
    tipo: z.literal("ao_vivo"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
  }),
]);
export type ProgressoAula = z.infer<typeof progressoAulaSchema>;

export const certificadoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("curso"),
    id: certificadoIdSchema,
    cursoId: cursoIdSchema,
    emitidoEm: z.iso.datetime(),
    codigoSelo: z.string().min(1),
  }),
  z.strictObject({
    tipo: z.literal("jornada"),
    id: certificadoIdSchema,
    jornadaId: jornadaIdSchema,
    emitidoEm: z.iso.datetime(),
    codigoSelo: z.string().min(1),
  }),
]);
export type Certificado = z.infer<typeof certificadoSchema>;

/** O que o link compartilhável do selo mostra para quem não tem conta. */
export const seloPublicoSchema = z.strictObject({
  codigoSelo: z.string().min(1),
  tipo: z.enum(["curso", "jornada"]),
  titulo: z.string().min(1),
  pessoa: z.string().min(1),
  emitidoEm: z.iso.datetime(),
});
export type SeloPublico = z.infer<typeof seloPublicoSchema>;

export const matriculaSchema = z.strictObject({
  cursoId: cursoIdSchema,
  matriculadoEm: z.iso.datetime(),
});
export type Matricula = z.infer<typeof matriculaSchema>;

export const progressoCursoSchema = z.strictObject({
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  /** `null` enquanto o aluno não se matriculou. */
  matricula: matriculaSchema.nullable(),
  aulas: z.array(progressoAulaSchema).readonly(),
  aulasConcluidas: z.int().nonnegative(),
  totalAulas: z.int().positive(),
  ultimaAtividadeEm: z.iso.datetime().nullable(),
});
export type ProgressoCurso = z.infer<typeof progressoCursoSchema>;

/** Visão administrativa: apenas progresso agregado por curso do próprio tenant. */
export const progressoDoAlunoSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  cursos: z
    .array(
      matriculaSchema.extend(
        progressoCursoSchema.pick({
          aulasConcluidas: true,
          totalAulas: true,
          ultimaAtividadeEm: true,
        }).shape,
      ),
    )
    .readonly(),
});
export type ProgressoDoAluno = z.infer<typeof progressoDoAlunoSchema>;

/** Faixa de aulas por semana que a meta aceita; a tela oferece a faixa toda. */
export const META_SEMANAL_MINIMA = 1;
export const META_SEMANAL_MAXIMA = 20;
export const aulasPorSemanaSchema = z
  .int()
  .min(META_SEMANAL_MINIMA)
  .max(META_SEMANAL_MAXIMA);

/** Meta semanal escolhida pelo aluno. Faltar um dia não zera nada. */
export const metaSemanalSchema = z.strictObject({
  aulasPorSemana: aulasPorSemanaSchema,
  origem: z.enum(["padrao", "aluno"]),
  semana: z.strictObject({
    inicio: z.iso.date(),
    dias: z
      .array(
        z.strictObject({
          data: z.iso.date(),
          aulasConcluidas: z.int().nonnegative(),
        }),
      )
      .length(7)
      .readonly(),
    aulasConcluidas: z.int().nonnegative(),
  }),
});
export type MetaSemanal = z.infer<typeof metaSemanalSchema>;

/** Reflexão privada: a empresa nunca lê o texto. */
export const reflexaoSchema = z.strictObject({
  id: reflexaoIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  pergunta: z.string().min(1),
  texto: z.string().min(1),
  enviadaEm: z.iso.datetime(),
});
export type Reflexao = z.infer<typeof reflexaoSchema>;

/** Instante real da conclusão, sem conteúdo de reflexão ou estado de sessão. */
export const conclusaoAulaSchema = z.strictObject({
  aulaId: aulaIdSchema,
  concluidaEm: z.iso.datetime(),
});
export type ConclusaoAula = z.infer<typeof conclusaoAulaSchema>;

export const meuProgressoSchema = z.strictObject({
  totais: z.strictObject({
    aulasConcluidas: z.int().nonnegative(),
    cursosConcluidos: z.int().nonnegative(),
    minutosEstudados: z.int().nonnegative(),
  }),
  metaSemanal: metaSemanalSchema,
  cursos: z.array(progressoCursoSchema).readonly(),
  certificados: z.array(certificadoSchema).readonly(),
  reflexoes: z.array(reflexaoSchema).readonly(),
  conclusoesAulas: z.array(conclusaoAulaSchema).readonly(),
});
export type MeuProgresso = z.infer<typeof meuProgressoSchema>;

/** Resposta de toda ação sobre uma aula: o novo estado e o que ela emitiu. */
export const resultadoAcaoProgressoSchema = z.strictObject({
  progresso: progressoAulaSchema,
  certificadosEmitidos: z.array(certificadoSchema).readonly(),
});
export type ResultadoAcaoProgresso = z.infer<
  typeof resultadoAcaoProgressoSchema
>;

export const trechoAssistidoSchema = z
  .strictObject({
    inicioSegundos: z.number().nonnegative(),
    fimSegundos: z.number().nonnegative(),
  })
  .refine((trecho) => trecho.fimSegundos > trecho.inicioSegundos, {
    message: "O fim do trecho vem depois do início",
  });
export type TrechoAssistido = z.infer<typeof trechoAssistidoSchema>;

const entradaAula = z.strictObject({ aulaId: aulaIdSchema });

export const progressoContrato = {
  matricular: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ cursoId: cursoIdSchema }))
      .output(progressoCursoSchema),
  ),
  meu: rotaAutenticada((base) => base.output(meuProgressoSchema)),
  doAluno: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ usuarioId: usuarioIdSchema }))
      .output(progressoDoAlunoSchema),
  ),
  doCurso: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ cursoId: cursoIdSchema }))
      .output(progressoCursoSchema),
  ),
  daAula: rotaAutenticada((base) =>
    base.input(entradaAula).output(progressoAulaSchema),
  ),
  concluirAulaTexto: rotaAutenticada((base) =>
    base.input(entradaAula).output(resultadoAcaoProgressoSchema),
  ),
  registrarAvancoVideo: rotaAutenticada((base) =>
    base
      .input(
        z.strictObject({
          aulaId: aulaIdSchema,
          posicaoSegundos: z.number().nonnegative(),
          trechos: z.array(trechoAssistidoSchema).readonly(),
        }),
      )
      .output(resultadoAcaoProgressoSchema),
  ),
  enviarReflexao: rotaAutenticada((base) =>
    base
      .input(
        z.strictObject({
          aulaId: aulaIdSchema,
          texto: z.string().trim().min(1).max(4000),
        }),
      )
      .output(reflexaoSchema),
  ),
  definirMetaSemanal: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ aulasPorSemana: aulasPorSemanaSchema }))
      .output(metaSemanalSchema),
  ),
  lerCertificados: rotaAutenticada((base) =>
    base.output(
      z.strictObject({ certificados: z.array(certificadoSchema).readonly() }),
    ),
  ),
  selo: rotaPublica((base) =>
    base
      .input(z.strictObject({ codigoSelo: z.string().min(1) }))
      .output(seloPublicoSchema),
  ),
};
