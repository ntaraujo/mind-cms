import { z } from "zod";

export const empresaIdSchema = z.string().min(1).brand<"EmpresaId">();
export type EmpresaId = z.infer<typeof empresaIdSchema>;

export const usuarioIdSchema = z.string().min(1).brand<"UsuarioId">();
export type UsuarioId = z.infer<typeof usuarioIdSchema>;

export const jornadaIdSchema = z.string().min(1).brand<"JornadaId">();
export type JornadaId = z.infer<typeof jornadaIdSchema>;

export const cursoIdSchema = z.string().min(1).brand<"CursoId">();
export type CursoId = z.infer<typeof cursoIdSchema>;

export const moduloIdSchema = z.string().min(1).brand<"ModuloId">();
export type ModuloId = z.infer<typeof moduloIdSchema>;

export const aulaIdSchema = z.string().min(1).brand<"AulaId">();
export type AulaId = z.infer<typeof aulaIdSchema>;

export const eventoAoVivoIdSchema = z.string().min(1).brand<"EventoAoVivoId">();
export type EventoAoVivoId = z.infer<typeof eventoAoVivoIdSchema>;

export const sessaoIdSchema = z.string().min(1).brand<"SessaoId">();
export type SessaoId = z.infer<typeof sessaoIdSchema>;

export const eventoDominioIdSchema = z
  .string()
  .min(1)
  .brand<"EventoDominioId">();
export type EventoDominioId = z.infer<typeof eventoDominioIdSchema>;

export const blocoIdSchema = z.string().min(1).brand<"BlocoId">();
export type BlocoId = z.infer<typeof blocoIdSchema>;

export const versaoConteudoIdSchema = z
  .string()
  .min(1)
  .brand<"VersaoConteudoId">();
export type VersaoConteudoId = z.infer<typeof versaoConteudoIdSchema>;

export const documentoApoioIdSchema = z
  .string()
  .min(1)
  .brand<"DocumentoApoioId">();
export type DocumentoApoioId = z.infer<typeof documentoApoioIdSchema>;

export const certificadoIdSchema = z.string().min(1).brand<"CertificadoId">();
export type CertificadoId = z.infer<typeof certificadoIdSchema>;

export const reflexaoIdSchema = z.string().min(1).brand<"ReflexaoId">();
export type ReflexaoId = z.infer<typeof reflexaoIdSchema>;

export const matriculaIdSchema = z.string().min(1).brand<"MatriculaId">();
export type MatriculaId = z.infer<typeof matriculaIdSchema>;

export const consentimentoIdSchema = z
  .string()
  .min(1)
  .brand<"ConsentimentoId">();
export type ConsentimentoId = z.infer<typeof consentimentoIdSchema>;

export const pedidoTitularIdSchema = z
  .string()
  .min(1)
  .brand<"PedidoTitularId">();
export type PedidoTitularId = z.infer<typeof pedidoTitularIdSchema>;

export const prazoPedidoTitularIdSchema = z
  .string()
  .min(1)
  .brand<"PrazoPedidoTitularId">();
export type PrazoPedidoTitularId = z.infer<typeof prazoPedidoTitularIdSchema>;

export const registroAuditoriaIdSchema = z
  .string()
  .min(1)
  .brand<"RegistroAuditoriaId">();
export type RegistroAuditoriaId = z.infer<typeof registroAuditoriaIdSchema>;
