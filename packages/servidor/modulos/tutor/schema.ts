import {
  dimensoesVetorTutor,
  type AvaliacaoTutor,
  type BlocoId,
  type EventoDominioId,
  type ConversaTutorId,
  type CursoId,
  type DesfechoTutor,
  type EmpresaId,
  type FonteTutor,
  type RespostaTutorId,
  type TrechoRespostaTutor,
  type UsuarioId,
} from "@mind/contrato";
import { sql, type SQL } from "drizzle-orm";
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
  vector,
  type PgColumn,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

const empresaDoContexto = (empresa: PgColumn): SQL =>
  sql`${empresa} = current_setting('app.empresa_id', true)`;
const usuarioDoContexto = (usuario: PgColumn): SQL =>
  sql`${usuario} = current_setting('app.usuario_id', true)`;
const sistema = sql`current_setting('app.usuario_id', true) = 'sistema'`;

const politicaIndexador = (
  nome: string,
  fonte: { tipo: PgColumn; fonteId: PgColumn },
) => {
  const contexto = sql`${sistema}
    and current_setting('app.tutor_indexar_ator', true) = 'tutor'
    and current_setting('app.tutor_indexar_fato', true) =
      case ${fonte.tipo}
        when 'aula' then 'aula.publicada'
        when 'documento' then 'documento_apoio.publicado'
      end
    and nullif(current_setting('app.tutor_indexar_evento', true), '') is not null
    and ${fonte.tipo} = current_setting('app.tutor_indexar_tipo', true)
    and ${fonte.fonteId} = current_setting('app.tutor_indexar_fonte', true)`;
  return pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: contexto,
    withCheck: contexto,
  });
};

export const tutorPublicacoes = pgTable.withRLS(
  "tutor_publicacoes",
  {
    tipo: text("tipo").notNull().$type<FonteTutor["tipo"]>(),
    fonteId: text("fonte_id").notNull(),
    versaoId: text("versao_id").notNull(),
    transcricao: text("transcricao", {
      enum: ["nao_necessaria", "indexada", "indisponivel"],
    }).notNull(),
    falhasTranscricao: jsonb("falhas_transcricao").notNull().$type<
      readonly ({
        blocoId: BlocoId;
      } & (
        | { origem: "carga_inicial" }
        | { origem: "publicacao"; eventoId: EventoDominioId }
      ) &
        (
          | {
              etapa: "leitura";
              codigo:
                | "nao_encontrado"
                | "conflito"
                | "sem_permissao"
                | "falha_servico";
            }
          | {
              etapa: "interpretacao";
              codigo: "falha_interpretacao";
            }
        ))[]
    >(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.tipo, tabela.fonteId] }),
    politicaIndexador("tutor_publicacoes_indexador", tabela),
    pgPolicy("tutor_publicacoes_confirmacao_exata", {
      for: "select",
      to: papelAplicacao,
      using: sql`current_setting('app.escopo', true) = 'tutor-confirmacao-plataforma'
        and nullif(current_setting('app.empresa_id', true), '') is not null
        and nullif(current_setting('app.usuario_id', true), '') is not null
        and ${tabela.tipo} = 'aula'
        and ${tabela.fonteId} = current_setting('app.tutor_confirmar_aula', true)
        and ${tabela.versaoId} = current_setting('app.tutor_confirmar_versao', true)`,
    }),
  ],
);

export const tutorTrechos = pgTable.withRLS(
  "tutor_trechos",
  {
    tipo: text("tipo").notNull().$type<FonteTutor["tipo"]>(),
    fonteId: text("fonte_id").notNull(),
    versaoId: text("versao_id").notNull(),
    ordem: integer("ordem").notNull(),
    cursoId: text("curso_id").$type<CursoId>(),
    fonte: jsonb("fonte").notNull().$type<FonteTutor>(),
    vetor: vector("vetor", { dimensions: dimensoesVetorTutor }).notNull(),
  },
  (tabela) => [
    primaryKey({
      columns: [tabela.tipo, tabela.fonteId, tabela.ordem],
    }),
    foreignKey({
      columns: [tabela.tipo, tabela.fonteId],
      foreignColumns: [tutorPublicacoes.tipo, tutorPublicacoes.fonteId],
      name: "tutor_trechos_publicacao_fk",
    }).onDelete("cascade"),
    index("tutor_trechos_vetor").using(
      "hnsw",
      tabela.vetor.op("vector_cosine_ops"),
    ),
    pgPolicy("tutor_trechos_autorizados", {
      for: "select",
      to: papelAplicacao,
      using: sql`nullif(current_setting('app.empresa_id', true), '') is not null and
        nullif(current_setting('app.usuario_id', true), '') is not null and
        (
          (${tabela.tipo} = 'documento' and ${tabela.cursoId} is null and
           nullif(current_setting('app.tutor_documentos_autorizados', true), '')::jsonb ->> ${tabela.fonteId} = ${tabela.versaoId})
          or
          (${tabela.tipo} = 'aula' and ${tabela.cursoId} is not null and
           nullif(current_setting('app.tutor_aulas_autorizadas', true), '')::jsonb -> ${tabela.fonteId}
             = jsonb_build_array(${tabela.versaoId}, ${tabela.cursoId}))
        )`,
    }),
    politicaIndexador("tutor_trechos_indexador", tabela),
  ],
);

const carimbo = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "string" }).notNull();

const registroDoAluno = (tabela: {
  readonly empresaId: PgColumn;
  readonly usuarioId: PgColumn;
}) =>
  sql`${empresaDoContexto(tabela.empresaId)} and ${usuarioDoContexto(tabela.usuarioId)}`;

export const tutorConversas = pgTable.withRLS(
  "tutor_conversas",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
    id: text("id").notNull().$type<ConversaTutorId>(),
    criadaEm: carimbo("criada_em"),
    expiraEm: carimbo("expira_em"),
  },
  (tabela) => {
    const proprietario = registroDoAluno(tabela);
    const alvoDoAlarme = sql`${empresaDoContexto(tabela.empresaId)} and ${sistema}
      and ${tabela.usuarioId} = current_setting('app.tutor_expirar_usuario', true)
      and ${tabela.id} = current_setting('app.tutor_expirar_conversa', true)
      and ${tabela.expiraEm} = nullif(current_setting('app.tutor_expirar_prazo', true), '')::timestamptz`;
    return [
      primaryKey({ columns: [tabela.empresaId, tabela.usuarioId, tabela.id] }),
      index("tutor_conversas_retencao").on(
        tabela.empresaId,
        tabela.usuarioId,
        tabela.expiraEm,
      ),
      pgPolicy("tutor_conversas_leitura", {
        for: "select",
        to: papelAplicacao,
        using: sql`${proprietario} and ${tabela.expiraEm} > now()`,
      }),
      pgPolicy("tutor_conversas_alarme_leitura", {
        for: "select",
        to: papelAplicacao,
        using: alvoDoAlarme,
      }),
      pgPolicy("tutor_conversas_alarme_exclusao", {
        for: "delete",
        to: papelAplicacao,
        using: alvoDoAlarme,
      }),
      pgPolicy("tutor_conversas_criacao", {
        for: "insert",
        to: papelAplicacao,
        withCheck: proprietario,
      }),
      pgPolicy("tutor_conversas_exclusao", {
        for: "delete",
        to: papelAplicacao,
        using: proprietario,
      }),
    ];
  },
);

export const tutorRespostas = pgTable.withRLS(
  "tutor_respostas",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
    id: text("id").notNull().$type<RespostaTutorId>(),
    conversaId: text("conversa_id").notNull().$type<ConversaTutorId>(),
    pergunta: text("pergunta").notNull(),
    trechos: jsonb("trechos").notNull().$type<readonly TrechoRespostaTutor[]>(),
    desfecho: text("desfecho").notNull().$type<DesfechoTutor>(),
    respondidaEm: carimbo("respondida_em"),
  },
  (tabela) => {
    const emConversaVigente = sql`${registroDoAluno(tabela)} and exists (
      select 1 from ${tutorConversas}
      where ${tutorConversas.empresaId} = ${tabela.empresaId}
        and ${tutorConversas.usuarioId} = ${tabela.usuarioId}
        and ${tutorConversas.id} = ${tabela.conversaId}
    )`;
    return [
      primaryKey({ columns: [tabela.empresaId, tabela.usuarioId, tabela.id] }),
      foreignKey({
        columns: [tabela.empresaId, tabela.usuarioId, tabela.conversaId],
        foreignColumns: [
          tutorConversas.empresaId,
          tutorConversas.usuarioId,
          tutorConversas.id,
        ],
        name: "tutor_respostas_conversa_fk",
      }).onDelete("cascade"),
      index("tutor_respostas_conversa").on(
        tabela.empresaId,
        tabela.usuarioId,
        tabela.conversaId,
      ),
      pgPolicy("tutor_respostas_conversa_vigente", {
        for: "all",
        to: papelAplicacao,
        using: emConversaVigente,
        withCheck: emConversaVigente,
      }),
    ];
  },
);

export const tutorAvaliacoes = pgTable.withRLS(
  "tutor_avaliacoes",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
    respostaId: text("resposta_id").notNull().$type<RespostaTutorId>(),
    avaliacao: text("avaliacao").notNull().$type<AvaliacaoTutor>(),
  },
  (tabela) => {
    const emRespostaVisivel = sql`${registroDoAluno(tabela)} and exists (
      select 1 from ${tutorRespostas}
      where ${tutorRespostas.empresaId} = ${tabela.empresaId}
        and ${tutorRespostas.usuarioId} = ${tabela.usuarioId}
        and ${tutorRespostas.id} = ${tabela.respostaId}
    )`;
    return [
      primaryKey({
        columns: [tabela.empresaId, tabela.usuarioId, tabela.respostaId],
      }),
      foreignKey({
        columns: [tabela.empresaId, tabela.usuarioId, tabela.respostaId],
        foreignColumns: [
          tutorRespostas.empresaId,
          tutorRespostas.usuarioId,
          tutorRespostas.id,
        ],
        name: "tutor_avaliacoes_resposta_fk",
      }).onDelete("cascade"),
      pgPolicy("tutor_avaliacoes_resposta_visivel", {
        for: "all",
        to: papelAplicacao,
        using: emRespostaVisivel,
        withCheck: emRespostaVisivel,
      }),
    ];
  },
);
