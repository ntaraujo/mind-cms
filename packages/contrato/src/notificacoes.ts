import type { EmpresaId, UsuarioId } from "./ids";
import type { EventoAoVivoResumo } from "./eventos-ao-vivo";
import type { Effect } from "effect";
import { eventIterator } from "@orpc/contract";
import { z } from "zod";

import { paginaEntradaSchema, paginaSchema } from "./paginacao";
import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const notificacaoIdSchema = z.string().min(1).brand<"NotificacaoId">();
export type NotificacaoId = z.infer<typeof notificacaoIdSchema>;

export const inscricaoPushSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }),
  expirationTime: z.number().int().nonnegative().nullable(),
  keys: z.strictObject({
    p256dh: z.base64url(),
    auth: z.base64url(),
  }),
});
export type InscricaoPush = z.infer<typeof inscricaoPushSchema>;

export const aparelhoNotificacaoIdSchema = z
  .uuid()
  .brand<"AparelhoNotificacaoId">();
export type AparelhoNotificacaoId = z.infer<typeof aparelhoNotificacaoIdSchema>;

export const entregaPushInternaSchema = z.strictObject({
  trabalho: z.literal("notificacao.push"),
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema,
  notificacaoId: notificacaoIdSchema,
  aparelhoId: aparelhoNotificacaoIdSchema,
});
export type EntregaPushInterna = z.infer<typeof entregaPushInternaSchema>;

export const tipoNotificacaoSchema = z.enum([
  "evento",
  "lembrete_reflexao",
  "prioridade",
]);
export type TipoNotificacao = z.infer<typeof tipoNotificacaoSchema>;

/** Para onde a notificação leva quando o aluno a abre. */
export const destinoNotificacaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("evento"), eventoId: eventoAoVivoIdSchema }),
  z.strictObject({ tipo: z.literal("aula"), aulaId: aulaIdSchema }),
  z.strictObject({ tipo: z.literal("curso"), cursoId: cursoIdSchema }),
]);
export type DestinoNotificacao = z.infer<typeof destinoNotificacaoSchema>;

/** Ação que o aluno faz direto da notificação, sem abrir a tela. */
export const acaoRapidaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("confirmar_presenca"),
    eventoId: eventoAoVivoIdSchema,
  }),
]);
export type AcaoRapida = z.infer<typeof acaoRapidaSchema>;

export const notificacaoSchema = z.strictObject({
  id: notificacaoIdSchema,
  tipo: tipoNotificacaoSchema,
  titulo: z.string().min(1),
  texto: z.string().min(1),
  criadaEm: z.iso.datetime(),
  lidaEm: z.iso.datetime().nullable(),
  destino: destinoNotificacaoSchema,
  /** `null` quando não há ação rápida ou ela já foi feita. */
  acaoRapida: acaoRapidaSchema.nullable(),
});
export type Notificacao = z.infer<typeof notificacaoSchema>;

/**
 * Uma página da caixa, da notificação mais nova para a mais antiga, com a
 * contagem de não lidas da caixa inteira.
 */
export const caixaNotificacoesSchema = paginaSchema(notificacaoSchema).extend({
  naoLidas: z.int().nonnegative(),
  /** O id do aviso mais novo da caixa inteira, de onde o tempo real continua. */
  cursor: notificacaoIdSchema.nullable(),
});
export type CaixaNotificacoes = z.infer<typeof caixaNotificacoesSchema>;

/** Liga ou desliga cada tipo de aviso; nada é enviado de um tipo desligado. */
export const preferenciasNotificacaoSchema = z.strictObject({
  evento: z.boolean(),
  lembrete_reflexao: z.boolean(),
  prioridade: z.boolean(),
});
export type PreferenciasNotificacao = z.infer<
  typeof preferenciasNotificacaoSchema
>;
export const preferenciasNotificacaoPadrao = {
  evento: true,
  lembrete_reflexao: true,
  prioridade: true,
} satisfies PreferenciasNotificacao;

export const notificacaoEnviadaPayloadSchema = z.strictObject({
  notificacaoId: notificacaoIdSchema,
  usuarioId: usuarioIdSchema,
  tipo: tipoNotificacaoSchema,
});
export type NotificacaoEnviadaPayload = z.infer<
  typeof notificacaoEnviadaPayloadSchema
>;

const porNotificacao = z.strictObject({ notificacaoId: notificacaoIdSchema });

export const notificacoesContrato = {
  registrarAparelho: rotaAutenticada(
    {
      recurso: "notificacoes.registrarAparelho",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(inscricaoPushSchema)
        .output(z.strictObject({ aparelhoId: aparelhoNotificacaoIdSchema })),
  ),
  caixa: rotaAutenticada(
    { recurso: "notificacoes.caixa", negativa: "borda", leitura: "dominio" },
    (base) => base.input(paginaEntradaSchema).output(caixaNotificacoesSchema),
  ),
  marcarLida: rotaAutenticada(
    {
      recurso: "notificacoes.marcarLida",
      negativa: "borda",
      leitura: "dominio",
    },
    (base) => base.input(porNotificacao).output(notificacaoSchema),
  ),
  /** Devolve quantas continuam não lidas: zero, salvo as que chegaram no meio. */
  marcarTodasLidas: rotaAutenticada(
    {
      recurso: "notificacoes.marcarTodasLidas",
      negativa: "borda",
      leitura: "dominio",
    },
    (base) => base.output(z.strictObject({ naoLidas: z.int().nonnegative() })),
  ),
  /** Executa a ação rápida da notificação e devolve a notificação já lida. */
  acaoRapida: rotaAutenticada(
    {
      recurso: "notificacoes.acaoRapida",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.input(porNotificacao).output(notificacaoSchema),
  ),
  preferencias: rotaAutenticada(
    {
      recurso: "notificacoes.preferencias",
      negativa: "borda",
      leitura: "dominio",
    },
    (base) => base.output(preferenciasNotificacaoSchema),
  ),
  ajustarPreferencias: rotaAutenticada(
    {
      recurso: "notificacoes.ajustarPreferencias",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(preferenciasNotificacaoSchema)
        .output(preferenciasNotificacaoSchema),
  ),
  /**
   * Tempo real: entrega cada notificação nova assim que ela é criada, sem
   * consulta periódica. A conexão fica aberta enquanto a tela estiver.
   */
  acompanhar: rotaAutenticada(
    {
      recurso: "notificacoes.acompanhar",
      negativa: "borda",
      leitura: "dominio",
    },
    (base) =>
      base
        .input(z.strictObject({ cursor: notificacaoIdSchema.nullable() }))
        .output(eventIterator(notificacaoSchema)),
  ),
};

/** Projeções mínimas dos módulos proprietários para consumo ordenado da saída. */
export interface LeiturasNotificacoes {
  readonly alunosElegiveis: (
    empresaId: EmpresaId,
    evento: EventoAoVivoResumo,
  ) => Effect.Effect<readonly UsuarioId[], Error>;
}
