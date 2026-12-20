import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

const data = (nome: string) => timestamp(nome, { withTimezone: true });
const id = () => text("id").primaryKey();
const datas = () => ({
  createdAt: data("criado_em").notNull().defaultNow(),
  updatedAt: data("atualizado_em").notNull().defaultNow(),
});
const credenciais = sql`current_setting('app.identidade_credenciais', true) = 'sim'`;
const empresa = (coluna: SQL) =>
  sql`${coluna} = current_setting('app.empresa_id', true)`;
const politica = (nome: string, filtro: SQL) =>
  pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: filtro,
    withCheck: filtro,
  });

export const usuarioIdentidade = pgTable.withRLS(
  "identidade_usuario",
  {
    id: id(),
    name: text("nome").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verificado").notNull().default(false),
    image: text("imagem"),
    role: text("papel"),
    banned: boolean("banido").default(false),
    banReason: text("motivo_banimento"),
    banExpires: data("fim_banimento"),
    ...datas(),
  },
  () => [politica("identidade_usuario_credenciais", credenciais)],
);

export const empresaIdentidade = pgTable.withRLS(
  "identidade_empresa",
  {
    id: id(),
    name: text("nome").notNull(),
    slug: text("slug").notNull().unique(),
    logo: text("logo"),
    metadata: text("metadados"),
    createdAt: data("criado_em").notNull(),
  },
  (tabela) => [
    politica("identidade_empresa_contexto", empresa(sql`${tabela.id}`)),
  ],
);

export const sessaoIdentidade = pgTable.withRLS(
  "identidade_sessao",
  {
    id: id(),
    token: text("token").notNull().unique(),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuarioIdentidade.id, { onDelete: "cascade" }),
    expiresAt: data("expira_em").notNull(),
    ipAddress: text("endereco_ip"),
    userAgent: text("agente_navegador"),
    impersonatedBy: text("identidade_simulada_por"),
    activeOrganizationId: text("empresa_ativa_id").references(
      () => empresaIdentidade.id,
      { onDelete: "set null" },
    ),
    verComoAluno: boolean("ver_como_aluno").notNull().default(false),
    ...datas(),
  },
  (tabela) => [
    politica("identidade_sessao_credenciais", credenciais),
    index("identidade_sessao_usuario_idx").on(tabela.userId),
  ],
);

export const contaIdentidade = pgTable.withRLS(
  "identidade_conta",
  {
    id: id(),
    accountId: text("conta_id").notNull(),
    providerId: text("provedor_id").notNull(),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuarioIdentidade.id, { onDelete: "cascade" }),
    accessToken: text("token_acesso"),
    refreshToken: text("token_renovacao"),
    idToken: text("token_identidade"),
    accessTokenExpiresAt: data("acesso_expira_em"),
    refreshTokenExpiresAt: data("renovacao_expira_em"),
    scope: text("escopo"),
    password: text("senha_hash"),
    ...datas(),
  },
  (tabela) => [
    politica("identidade_conta_credenciais", credenciais),
    index("identidade_conta_usuario_idx").on(tabela.userId),
    uniqueIndex("identidade_conta_provedor_conta_idx").on(
      tabela.providerId,
      tabela.accountId,
    ),
  ],
);

export const verificacaoIdentidade = pgTable.withRLS(
  "identidade_verificacao",
  {
    id: id(),
    identifier: text("identificador").notNull(),
    value: text("valor").notNull(),
    expiresAt: data("expira_em").notNull(),
    ...datas(),
  },
  (tabela) => [
    politica("identidade_verificacao_credenciais", credenciais),
    index("identidade_verificacao_identificador_idx").on(tabela.identifier),
  ],
);

export const membroIdentidade = pgTable.withRLS(
  "identidade_membro",
  {
    id: id(),
    organizationId: text("empresa_id")
      .notNull()
      .references(() => empresaIdentidade.id, { onDelete: "cascade" }),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuarioIdentidade.id, { onDelete: "cascade" }),
    role: text("papel", { enum: ["aluno", "admin"] }).notNull(),
    createdAt: data("criado_em").notNull(),
  },
  (tabela) => [
    politica(
      "identidade_membro_empresa",
      empresa(sql`${tabela.organizationId}`),
    ),
    pgPolicy("identidade_membro_proprio", {
      for: "select",
      to: papelAplicacao,
      using: sql`${credenciais} and ${tabela.userId} = current_setting('app.usuario_id', true)`,
    }),
    uniqueIndex("identidade_membro_empresa_usuario_idx").on(
      tabela.organizationId,
      tabela.userId,
    ),
    index("identidade_membro_usuario_idx").on(tabela.userId),
  ],
);

/**
 * Projeção mínima para certificado: só o nome do aluno vinculado.
 * A fonte é `identidade_usuario.nome`; quem cria o vínculo grava a projeção
 * na mesma transação. O serviço lê esta relação, nunca o perfil completo.
 * Empresa e usuário do alvo vão em configurações transacionais dedicadas e
 * separadas (sem concatenação): IDs aceitam qualquer texto não vazio,
 * inclusive `:`; codificar o par numa string só colidiria pares distintos.
 */
export const nomeCertificadoIdentidade = pgTable.withRLS(
  "identidade_nome_certificado",
  {
    empresaId: text("empresa_id").notNull(),
    usuarioId: text("usuario_id").notNull(),
    nome: text("nome").notNull(),
  },
  (tabela) => {
    const escrita = sql`${credenciais} and ${tabela.empresaId} = current_setting('app.empresa_id', true)`;
    return [
      primaryKey({ columns: [tabela.empresaId, tabela.usuarioId] }),
      foreignKey({
        name: "identidade_nome_certificado_vinculo",
        columns: [tabela.empresaId, tabela.usuarioId],
        foreignColumns: [
          membroIdentidade.organizationId,
          membroIdentidade.userId,
        ],
      }).onDelete("cascade"),
      pgPolicy("identidade_nome_certificado_servico", {
        for: "select",
        to: papelAplicacao,
        using: sql`current_setting('app.escopo', true) = 'identidade-servico:eventos-ao-vivo' and ${tabela.empresaId} = current_setting('app.identidade_servico_empresa_id', true) and ${tabela.usuarioId} = current_setting('app.identidade_servico_usuario_id', true)`,
      }),
      // Sem esta leitura estreita do dono, UPDATE/DELETE futuros com WHERE
      // não enxergam a linha (rowCount 0): só a projeção do próprio titular
      // na empresa do contexto, padrão de `identidade_membro_proprio`.
      pgPolicy("identidade_nome_certificado_proprio", {
        for: "select",
        to: papelAplicacao,
        using: sql`${credenciais} and ${tabela.empresaId} = current_setting('app.empresa_id', true) and ${tabela.usuarioId} = current_setting('app.usuario_id', true)`,
      }),
      pgPolicy("identidade_nome_certificado_criacao", {
        for: "insert",
        to: papelAplicacao,
        withCheck: escrita,
      }),
      pgPolicy("identidade_nome_certificado_atualizacao", {
        for: "update",
        to: papelAplicacao,
        using: escrita,
        withCheck: escrita,
      }),
      pgPolicy("identidade_nome_certificado_remocao", {
        for: "delete",
        to: papelAplicacao,
        using: escrita,
      }),
    ];
  },
);

export const conviteIdentidade = pgTable.withRLS(
  "identidade_convite",
  {
    id: id(),
    organizationId: text("empresa_id")
      .notNull()
      .references(() => empresaIdentidade.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("papel"),
    status: text("estado").notNull().default("pending"),
    inviterId: text("autor_id")
      .notNull()
      .references(() => usuarioIdentidade.id, { onDelete: "cascade" }),
    expiresAt: data("expira_em").notNull(),
    createdAt: data("criado_em").notNull().defaultNow(),
  },
  (tabela) => [
    politica(
      "identidade_convite_empresa",
      empresa(sql`${tabela.organizationId}`),
    ),
    index("identidade_convite_empresa_email_idx").on(
      tabela.organizationId,
      tabela.email,
    ),
  ],
);

export const chaveIdentidade = pgTable.withRLS(
  "identidade_chave_api",
  {
    id: id(),
    configId: text("configuracao_id").notNull().default("default"),
    referenceId: text("empresa_id")
      .notNull()
      .references(() => empresaIdentidade.id, { onDelete: "cascade" }),
    name: text("nome"),
    start: text("inicio"),
    prefix: text("prefixo"),
    key: text("chave_hash").notNull().unique(),
    enabled: boolean("ativa").default(true),
    refillInterval: integer("intervalo_recarga"),
    refillAmount: integer("quantidade_recarga"),
    lastRefillAt: data("ultima_recarga"),
    rateLimitEnabled: boolean("limite_ativo").default(true),
    rateLimitTimeWindow: integer("janela_limite"),
    rateLimitMax: integer("maximo_limite"),
    requestCount: integer("total_requisicoes").default(0),
    remaining: integer("restantes"),
    lastRequest: data("ultima_requisicao"),
    expiresAt: data("expira_em"),
    permissions: text("escopos"),
    metadata: text("metadados"),
    ...datas(),
  },
  (tabela) => {
    const chaveVerificada = sql`${tabela.key} = current_setting('app.identidade_chave_hash', true)`;
    return [
      politica("identidade_chave_empresa", empresa(sql`${tabela.referenceId}`)),
      pgPolicy("identidade_chave_verificar", {
        for: "select",
        to: papelAplicacao,
        using: chaveVerificada,
      }),
      pgPolicy("identidade_chave_consumir", {
        for: "update",
        to: papelAplicacao,
        using: chaveVerificada,
        withCheck: chaveVerificada,
      }),
      index("identidade_chave_empresa_idx").on(tabela.referenceId),
    ];
  },
);

export const schemaBetterAuth = {
  user: usuarioIdentidade,
  account: contaIdentidade,
  session: sessaoIdentidade,
  verification: verificacaoIdentidade,
  organization: empresaIdentidade,
  member: membroIdentidade,
  invitation: conviteIdentidade,
  apikey: chaveIdentidade,
};
