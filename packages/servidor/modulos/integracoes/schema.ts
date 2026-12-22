import type {
  DestinoWebhook,
  EmpresaId,
  EntregaWebhook,
  EventoDominioId,
  TipoEventoSaida,
  SinalRecebidoPayload,
} from "@mind/contrato";
import { sql, type SQLWrapper } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { EnvelopeSegredoWebhook } from "./segredo";
import { papelAplicacao } from "../../src/banco/papel";

const empresa = () => text("empresa_id").$type<EmpresaId>().notNull();
const instante = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "string" });

const isolamento = (nome: string, t: { empresaId: SQLWrapper }) => {
  const condicao = sql`${t.empresaId} = nullif(current_setting('app.empresa_id', true), '')`;
  return pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: condicao,
    withCheck: condicao,
  });
};

export const destinosWebhook = pgTable.withRLS(
  "destinos_webhook",
  {
    empresaId: empresa(),
    id: uuid("id").$type<DestinoWebhook["id"]>().notNull(),
    url: text("url").notNull(),
    segredoProtegido: jsonb("segredo_protegido")
      .$type<EnvelopeSegredoWebhook>()
      .notNull(),
    eventos: jsonb("eventos").$type<DestinoWebhook["eventos"]>().notNull(),
    criadoEm: instante("criado_em").notNull(),
    removidoEm: instante("removido_em"),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.id] }),
    index("destinos_webhook_por_empresa").on(
      t.empresaId,
      t.removidoEm,
      t.criadoEm,
    ),
    isolamento("destinos_webhook_por_empresa_rls", t),
  ],
);

export const entregasWebhook = pgTable.withRLS(
  "entregas_webhook",
  {
    empresaId: empresa(),
    id: uuid("id").$type<EntregaWebhook["id"]>().notNull(),
    destinoId: uuid("destino_id").$type<DestinoWebhook["id"]>().notNull(),
    eventoId: text("evento_id").$type<EventoDominioId>().notNull(),
    tipo: text("tipo").$type<TipoEventoSaida>().notNull(),
    corpo: text("corpo").notNull(),
      situacao: text("situacao").$type<EntregaWebhook["situacao"]>().notNull(),
      publicacaoId: uuid("publicacao_id"),
      publicacaoExpiraEm: instante("publicacao_expira_em"),
      publicacao: text("publicacao", {enum:["aceita","falhou","prazo"]}),
    tentativas: integer("tentativas").notNull(),
    ultimaTentativaEm: instante("ultima_tentativa_em"),
    codigoResposta: integer("codigo_resposta"),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.id] }),
    unique("webhook_um_envio_por_evento_destino").on(
      t.empresaId,
      t.eventoId,
      t.destinoId,
    ),
    foreignKey({
      name: "webhook_destino_da_empresa",
      columns: [t.empresaId, t.destinoId],
      foreignColumns: [destinosWebhook.empresaId, destinosWebhook.id],
    }),
    index("entregas_webhook_por_destino").on(
      t.empresaId,
      t.destinoId,
      t.ultimaTentativaEm,
    ),
    isolamento("entregas_webhook_por_empresa_rls", t),
  ],
);

export const tentativasWebhook = pgTable.withRLS(
  "tentativas_webhook",
  {
    empresaId: empresa(),
    entregaId: uuid("entrega_id").$type<EntregaWebhook["id"]>().notNull(),
    numero: integer("numero").notNull(),
    iniciadaEm: instante("iniciada_em").notNull(),
    finalizadaEm: instante("finalizada_em"),
    codigoResposta: integer("codigo_resposta"),
    resultado:
      text("resultado").$type<
        EntregaWebhook["historicoTentativas"][number]["resultado"]
      >(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.entregaId, t.numero] }),
    foreignKey({
      name: "webhook_tentativa_da_entrega",
      columns: [t.empresaId, t.entregaId],
      foreignColumns: [entregasWebhook.empresaId, entregasWebhook.id],
    }),
    isolamento("tentativas_webhook_por_empresa_rls", t),
  ],
);

export const sinaisIntegracao = pgTable.withRLS(
  "sinais_integracao",
  {
    empresaId: empresa(),
    eventoId: text("evento_id").$type<EventoDominioId>().notNull(),
    recebidoEm: instante("recebido_em").notNull(),
    validadeAte: instante("validade_ate"),
    payload: jsonb("payload")
      .$type<
        Extract<SinalRecebidoPayload, { origem: { tipo: "integracao" } }>
      >()
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.eventoId] }),
    index("sinais_integracao_por_validade").on(t.empresaId, t.validadeAte),
    isolamento("sinais_integracao_por_empresa_rls", t),
  ],
);
