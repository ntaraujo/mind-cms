import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const matriculaIdSchema = z
  .string()
  .min(1)
  .brand<"MatriculaId">();
export type MatriculaId = z.infer<typeof matriculaIdSchema>;

export const certificadoIdSchema = z
  .string()
  .min(1)
  .brand<"CertificadoId">();
export type CertificadoId = z.infer<typeof certificadoIdSchema>;

export const reflexaoIdSchema = z.string().min(1).brand<"ReflexaoId">();
export type ReflexaoId = z.infer<typeof reflexaoIdSchema>;

export const situacaoMatriculaSchema = z.enum(["ativa", "concluida"]);
export type SituacaoMatricula = z.infer<typeof situacaoMatriculaSchema>;

export const situacaoProgressoAulaSchema = z.enum([
  "em_andamento",
  "concluida",
]);
export type SituacaoProgressoAula = z.infer<
  typeof situacaoProgressoAulaSchema
>;

export const tipoCertificadoSchema = z.enum(["curso", "jornada"]);
export type TipoCertificado = z.infer<typeof tipoCertificadoSchema>;

const dataHoraSchema = z.iso.datetime();

export const matriculaSchema = z.strictObject({
  id: matriculaIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  situacao: situacaoMatriculaSchema,
  criadaEm: dataHoraSchema,
  concluidaEm: dataHoraSchema.nullable(),
});
export type Matricula = z.infer<typeof matriculaSchema>;

export const progressoAulaSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  situacao: situacaoProgressoAulaSchema,
  posicaoAtualSegundos: z.int().nonnegative(),
  tempoAssistidoSegundos: z.int().nonnegative(),
  duracaoTotalSegundos: z.int().positive().nullable(),
  iniciadaEm: dataHoraSchema,
  concluidaEm: dataHoraSchema.nullable(),
});
export type ProgressoAula = z.infer<typeof progressoAulaSchema>;

export const conclusaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("aula"),
    alvoId: aulaIdSchema,
    concluidaEm: dataHoraSchema,
  }),
  z.strictObject({
    tipo: z.literal("curso"),
    alvoId: cursoIdSchema,
    concluidaEm: dataHoraSchema,
  }),
  z.strictObject({
    tipo: z.literal("jornada"),
    alvoId: jornadaIdSchema,
    concluidaEm: dataHoraSchema,
  }),
]);
export type Conclusao = z.infer<typeof conclusaoSchema>;

export const reflexaoSchema = z.strictObject({
  id: reflexaoIdSchema,
  aulaId: aulaIdSchema,
  textoMascarado: z.string(),
  enviadaEm: dataHoraSchema,
});
export type Reflexao = z.infer<typeof reflexaoSchema>;

export const metaSemanalSchema = z.strictObject({
  metaAulasPorSemana: z.int().positive(),
  atualizadaEm: dataHoraSchema,
});
export type MetaSemanal = z.infer<typeof metaSemanalSchema>;

export const certificadoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    id: certificadoIdSchema,
    tipo: z.literal("curso"),
    alvoId: cursoIdSchema,
    codigoSelo: z.string().min(1),
    linkSelo: z.string().min(1),
    emitidoEm: dataHoraSchema,
  }),
  z.strictObject({
    id: certificadoIdSchema,
    tipo: z.literal("jornada"),
    alvoId: jornadaIdSchema,
    codigoSelo: z.string().min(1),
    linkSelo: z.string().min(1),
    emitidoEm: dataHoraSchema,
  }),
]);
export type Certificado = z.infer<typeof certificadoSchema>;

export const matricularEntradaSchema = z.strictObject({
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
});
export type MatricularEntrada = z.infer<typeof matricularEntradaSchema>;

export const matricularSaidaSchema = z.strictObject({
  matricula: matriculaSchema,
});

export const registrarAvancoVideoEntradaSchema = z
  .strictObject({
    aulaId: aulaIdSchema,
    cursoId: cursoIdSchema,
    posicaoAtualSegundos: z.int().nonnegative(),
    tempoAssistidoSegundos: z.int().nonnegative(),
    duracaoTotalSegundos: z.int().positive(),
  })
  .refine(
    (entrada) =>
      entrada.tempoAssistidoSegundos <= entrada.duracaoTotalSegundos,
    { message: "Tempo assistido maior que a duração do vídeo" },
  );
export type RegistrarAvancoVideoEntrada = z.infer<
  typeof registrarAvancoVideoEntradaSchema
>;

export const registrarAvancoVideoSaidaSchema = z.strictObject({
  progresso: progressoAulaSchema,
  aulaConcluidaAgora: z.boolean(),
});

export const marcarAulaTextoConcluidaEntradaSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
export type MarcarAulaTextoConcluidaEntrada = z.infer<
  typeof marcarAulaTextoConcluidaEntradaSchema
>;

export const marcarAulaTextoConcluidaSaidaSchema = z.strictObject({
  progresso: progressoAulaSchema,
});

export const enviarReflexaoEntradaSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  texto: z.string().min(1),
});
export type EnviarReflexaoEntrada = z.infer<
  typeof enviarReflexaoEntradaSchema
>;

export const enviarReflexaoSaidaSchema = z.strictObject({
  reflexao: reflexaoSchema,
});

export const lerMeuProgressoSaidaSchema = z.strictObject({
  matriculas: z.array(matriculaSchema),
  aulas: z.array(progressoAulaSchema),
  conclusoes: z.array(conclusaoSchema),
  reflexoes: z.array(reflexaoSchema),
  metaSemanal: metaSemanalSchema.nullable(),
});

export const lerCertificadosSaidaSchema = z.strictObject({
  certificados: z.array(certificadoSchema),
});

export const definirMetaSemanalEntradaSchema = z.strictObject({
  metaAulasPorSemana: z.int().positive(),
});
export type DefinirMetaSemanalEntrada = z.infer<
  typeof definirMetaSemanalEntradaSchema
>;

export const definirMetaSemanalSaidaSchema = z.strictObject({
  metaSemanal: metaSemanalSchema,
});

export const progressoContrato = {
  matricular: rotaAutenticada((base) =>
    base
      .input(matricularEntradaSchema)
      .output(matricularSaidaSchema),
  ),
  registrarAvancoVideo: rotaAutenticada((base) =>
    base
      .input(registrarAvancoVideoEntradaSchema)
      .output(registrarAvancoVideoSaidaSchema),
  ),
  marcarAulaTextoConcluida: rotaAutenticada((base) =>
    base
      .input(marcarAulaTextoConcluidaEntradaSchema)
      .output(marcarAulaTextoConcluidaSaidaSchema),
  ),
  enviarReflexao: rotaAutenticada((base) =>
    base.input(enviarReflexaoEntradaSchema).output(enviarReflexaoSaidaSchema),
  ),
  lerMeuProgresso: rotaAutenticada((base) =>
    base.output(lerMeuProgressoSaidaSchema),
  ),
  lerCertificados: rotaAutenticada((base) =>
    base.output(lerCertificadosSaidaSchema),
  ),
  definirMetaSemanal: rotaAutenticada((base) =>
    base
      .input(definirMetaSemanalEntradaSchema)
      .output(definirMetaSemanalSaidaSchema),
  ),
};

export const matriculaCriadaPayloadSchema = z.strictObject({
  matriculaId: matriculaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
});

export const aulaIniciadaPayloadSchema = z.strictObject({
  matriculaId: matriculaIdSchema,
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});

export const aulaConcluidaPayloadSchema = z.strictObject({
  matriculaId: matriculaIdSchema,
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});

export const cursoConcluidoPayloadSchema = z.strictObject({
  matriculaId: matriculaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
});

export const trilhaConcluidaPayloadSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  jornadaId: jornadaIdSchema,
});

export const reflexaoEnviadaPayloadSchema = z.strictObject({
  reflexaoId: reflexaoIdSchema,
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
});

export const certificadoEmitidoPayloadSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    certificadoId: certificadoIdSchema,
    usuarioId: usuarioIdSchema,
    tipo: z.literal("curso"),
    alvoId: cursoIdSchema,
    codigoSelo: z.string().min(1),
  }),
  z.strictObject({
    certificadoId: certificadoIdSchema,
    usuarioId: usuarioIdSchema,
    tipo: z.literal("jornada"),
    alvoId: jornadaIdSchema,
    codigoSelo: z.string().min(1),
  }),
]);

export const presencaRegistradaPayloadSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
