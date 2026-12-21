import type {
  AparelhoNotificacaoId,
  EmpresaId,
  EventoAoVivoId,
  EventoDominioId,
  InscricaoPush,
  Notificacao,
  NotificacaoId,
  PreferenciasNotificacao,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { papelAplicacao } from "../../src/banco/papel";

const acesso = (
  empresaId: ReturnType<typeof sql>,
  usuarioId: ReturnType<typeof sql>,
) =>
  sql`${empresaId} = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in (${usuarioId}, 'sistema')`;

const dono = () => ({
  empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
  usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
});

export type PlanejamentoPush = ReadonlyArray<
  | { readonly aparelhoId: AparelhoNotificacaoId; readonly estado: "pendente" }
  | { readonly aparelhoId: AparelhoNotificacaoId; readonly estado: "iniciada" }
  | { readonly aparelhoId: AparelhoNotificacaoId; readonly estado: "entregue" }
  | { readonly aparelhoId: AparelhoNotificacaoId; readonly estado: "falhou" }
  | {
      readonly aparelhoId: AparelhoNotificacaoId;
      readonly estado: "cancelado";
      readonly motivo: "preferencia" | "sem_aparelho" | "expirado";
    }
>;

export const aparelhosNotificacao = pgTable.withRLS(
  "notificacao_aparelhos",
  {
    ...dono(),
    id: text("id").primaryKey().$type<AparelhoNotificacaoId>(),
    endpoint: text("endpoint").notNull(),
    inscricao: jsonb("inscricao").notNull().$type<InscricaoPush>(),
  },
  (t) => {
    const regra = acesso(sql`${t.empresaId}`, sql`${t.usuarioId}`);
    return [
      unique("notificacao_aparelho_por_dono").on(
        t.empresaId,
        t.usuarioId,
        t.endpoint,
      ),
      pgPolicy("notificacao_aparelho_dono", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);

export const preferenciasNotificacao = pgTable.withRLS(
  "notificacao_preferencias",
  {
    ...dono(),
    sequencia: bigint("sequencia", { mode: "bigint" }).notNull().default(0n),
    preferencias: jsonb("preferencias")
      .notNull()
      .$type<PreferenciasNotificacao>(),
  },
  (t) => {
    const regra = acesso(sql`${t.empresaId}`, sql`${t.usuarioId}`);
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId] }),
      pgPolicy("notificacao_preferencia_dono", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);

export const notificacoesEnviadas = pgTable.withRLS(
  "notificacao_enviadas",
  {
    ...dono(),
    id: text("id").primaryKey().$type<NotificacaoId>(),
    sequencia: bigint("sequencia", { mode: "bigint" }).notNull(),
    origem: text("evento_origem").notNull().$type<EventoDominioId>(),
    encontro: text("encontro").$type<EventoAoVivoId>(),
    dados: jsonb("dados").notNull().$type<Omit<Notificacao, "lidaEm">>(),
    planejamentoPush: jsonb("planejamento_push")
      .notNull()
      .$type<PlanejamentoPush>(),
    lidaEm: timestamp("lida_em", { withTimezone: true, mode: "date" }),
    acaoConcluida: boolean("acao_concluida").default(false).notNull(),
  },
  (t) => {
    const regra = acesso(sql`${t.empresaId}`, sql`${t.usuarioId}`);
    return [
      unique("notificacao_por_fato_e_dono").on(
        t.empresaId,
        t.usuarioId,
        t.origem,
      ),
      index("notificacao_caixa_por_dono").on(
        t.empresaId,
        t.usuarioId,
        t.sequencia,
      ),
      index("notificacao_encontro_por_dono").on(
        t.empresaId,
        t.usuarioId,
        t.encontro,
      ),
      pgPolicy("notificacao_enviada_dono", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);

export const encontrosConfirmadosNotificacao = pgTable.withRLS(
  "notificacao_encontros_confirmados",
  {
    ...dono(),
    eventoId: text("evento_id").notNull().$type<EventoAoVivoId>(),
  },
  (t) => {
    const regra = acesso(sql`${t.empresaId}`, sql`${t.usuarioId}`);
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId, t.eventoId] }),
      pgPolicy("notificacao_encontro_confirmado_dono", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);

export const fatosProcessadosNotificacao = pgTable.withRLS(
  "notificacao_fatos_processados",
  {
    ...dono(),
    eventoId: text("evento_id").notNull().$type<EventoDominioId>(),
  },
  (t) => {
    const regra = acesso(sql`${t.empresaId}`, sql`${t.usuarioId}`);
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId, t.eventoId] }),
      pgPolicy("notificacao_fato_processado_dono", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);

export const agendasProcessadasNotificacao = pgTable.withRLS(
  "notificacao_agendas_processadas",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    eventoId: text("evento_id").notNull().$type<EventoDominioId>(),
  },
  (t) => {
    const regra = sql`${t.empresaId} = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') = 'sistema'`;
    return [
      primaryKey({ columns: [t.empresaId, t.eventoId] }),
      pgPolicy("notificacao_agenda_processada_sistema", {
        for: "all",
        to: papelAplicacao,
        using: regra,
        withCheck: regra,
      }),
    ];
  },
);
