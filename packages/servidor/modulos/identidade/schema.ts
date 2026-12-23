import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { leitorVinculo, papelAplicacao } from "../../src/banco/papel";

const data = (nome: string) => timestamp(nome, { withTimezone: true });
const id = () => text("id").primaryKey();
const datas = () => ({
  createdAt: data("criado_em").notNull().defaultNow(),
  updatedAt: data("atualizado_em").notNull().defaultNow(),
});
const credenciais = sql`current_setting('app.identidade_credenciais', true) = 'sim'`;
const contextoEmpresaIdentidade = sql`current_setting('app.identidade_contexto_empresa', true) = 'sim'`;
export const escopoCadastro = "identidade-cadastro-aluno:";
export const escopoExclusao = "identidade-exclusao-titular:";
const cadastroDe = (usuario: SQL) =>
  sql`${contextoEmpresaIdentidade} and current_setting('app.escopo', true) = concat('identidade-cadastro-aluno:', ${usuario})`;
const exclusaoDe = (usuario: SQL) =>
  sql`current_setting('app.escopo', true) = concat('identidade-exclusao-titular:', ${usuario})`;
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
  (tabela) => [
    politica("identidade_usuario_credenciais", credenciais),
    pgPolicy("usuario_vinculo_confirmado", {
      for: "select",
      to: leitorVinculo,
      using: sql`${tabela.id} = current_setting('app.vinculo_usuario', true) and exists (select 1 from public.identidade_membro m where m.empresa_id = current_setting('app.empresa_id', true) and m.usuario_id = ${tabela.id} and m.papel = 'aluno')`,
    }),
    // Leitura de membros: só usuários vinculados à empresa do contexto e
    // só no contexto restrito da identidade. Sem a flag de credenciais,
    // conta segue fora do alcance; sem a flag do módulo, outros módulos
    // não alcançam esta leitura só por definir a empresa.
    pgPolicy("identidade_usuario_membro_empresa", {
      for: "select",
      to: papelAplicacao,
      using: sql`${contextoEmpresaIdentidade} and exists (select 1 from identidade_membro m where m.empresa_id = current_setting('app.empresa_id', true) and m.usuario_id = ${tabela.id})`,
    }),
    pgPolicy("identidade_usuario_cadastro_leitura", {
      for: "select",
      to: papelAplicacao,
      using: cadastroDe(sql`${tabela.id}`),
    }),
    pgPolicy("identidade_usuario_cadastro_insercao", {
      for: "insert",
      to: papelAplicacao,
      withCheck: sql`${cadastroDe(sql`${tabela.id}`)} and ${tabela.role} = 'usuario'`,
    }),
    pgPolicy("identidade_usuario_titular_leitura", {
      for: "select",
      to: papelAplicacao,
      using: exclusaoDe(sql`${tabela.id}`),
    }),
    pgPolicy("identidade_usuario_titular_exclusao", {
      for: "delete",
      to: papelAplicacao,
      using: exclusaoDe(sql`${tabela.id}`),
    }),
  ],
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
    // O vínculo com a empresa conferido no banco na última leitura sem o
    // cache da sessão. Vai junto no cookie do cache (5 min): nesse prazo, a
    // sessão não lê o vínculo de novo. Nulo enquanto nenhuma leitura no
    // banco o conferiu (logo depois de entrar) ou quando ele deixou de
    // existir; nos dois casos o cache não vale e a leitura vai ao banco.
    vinculoEmpresaId: text("vinculo_empresa_id").references(
      () => empresaIdentidade.id,
      { onDelete: "set null" },
    ),
    vinculoPapel: text("vinculo_papel", { enum: ["aluno", "admin"] }),
    ...datas(),
  },
  (tabela) => [
    politica("identidade_sessao_credenciais", credenciais),
    // Gestão de chaves autentica pelo cabeçalho dentro da própria
    // transação: só as sessões do ator, só leitura e a limpeza da sessão
    // expirada que o plugin faz. Sessão de terceiro segue inacessível.
    pgPolicy("identidade_sessao_propria_leitura", {
      for: "select",
      to: papelAplicacao,
      using: sql`${contextoEmpresaIdentidade} and ${tabela.userId} = current_setting('app.usuario_id', true)`,
    }),
    pgPolicy("identidade_sessao_propria_exclusao", {
      for: "delete",
      to: papelAplicacao,
      using: sql`${contextoEmpresaIdentidade} and ${tabela.userId} = current_setting('app.usuario_id', true)`,
    }),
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
  (tabela) => {
    const contaDoCadastro = sql`${cadastroDe(sql`${tabela.userId}`)} and ${tabela.providerId} = 'credential' and ${tabela.accountId} = ${tabela.userId}`;
    return [
      politica("identidade_conta_credenciais", credenciais),
      pgPolicy("identidade_conta_cadastro_leitura", {
        for: "select",
        to: papelAplicacao,
        using: contaDoCadastro,
      }),
      pgPolicy("identidade_conta_cadastro_insercao", {
        for: "insert",
        to: papelAplicacao,
        withCheck: contaDoCadastro,
      }),
      index("identidade_conta_usuario_idx").on(tabela.userId),
      uniqueIndex("identidade_conta_provedor_conta_idx").on(
        tabela.providerId,
        tabela.accountId,
      ),
    ];
  },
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

/**
 * O nome confirmado para certificado vive no próprio vínculo, só para
 * aluno (admin fica nulo): quem cria o vínculo grava o nome na mesma
 * transação, pela policy de empresa já existente, e remover usuário ou
 * vínculo apaga o nome junto. A única policy nova é a leitura estreita
 * de serviço autorizada: papel aluno, nome não-nulo e escopo exato do
 * alvo em `app.escopo`, codificado com o comprimento da empresa para
 * pares com `:` nos IDs não colidirem, sem variável transacional nova.
 * No contexto de serviço nenhuma outra tabela de identidade é legível.
 */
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
    nomeCertificado: text("nome_certificado"),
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
    pgPolicy("membro_vinculo_confirmado", {
      for: "select",
      to: leitorVinculo,
      using: sql`${tabela.organizationId} = current_setting('app.empresa_id', true) and ${tabela.userId} = current_setting('app.vinculo_usuario', true) and ${tabela.role} = 'aluno'`,
    }),
    pgPolicy("identidade_membro_titular_leitura", {
      for: "select",
      to: papelAplicacao,
      using: exclusaoDe(sql`${tabela.userId}`),
    }),
    pgPolicy("identidade_membro_nome_certificado_servico", {
      for: "select",
      to: papelAplicacao,
      using: sql`${tabela.role} = 'aluno' and ${tabela.nomeCertificado} is not null and current_setting('app.escopo', true) = concat('identidade-servico:eventos-ao-vivo:', length(${tabela.organizationId}), ':', ${tabela.organizationId}, ':', ${tabela.userId})`,
    }),
    uniqueIndex("identidade_membro_empresa_usuario_idx").on(
      tabela.organizationId,
      tabela.userId,
    ),
    index("identidade_membro_usuario_idx").on(tabela.userId),
  ],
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
