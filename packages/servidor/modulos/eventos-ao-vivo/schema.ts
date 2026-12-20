import type {
  ArquivoMidiaId,
  AulaId,
  CodigoQr,
  CursoId,
  EmpresaId,
  EventoAoVivoId,
  JornadaId,
  ModalidadeEvento,
  OrigemPresenca,
  SessaoId,
  UsuarioId,
} from "@mind/contrato";
import { sql, type SQLWrapper } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/schema";

const empresa = () => text("empresa_id").$type<EmpresaId>().notNull();
const instante = (nome: string) => timestamp(nome, { withTimezone: true });
const isolamento = (nome: string, tabela: { empresaId: SQLWrapper }) => {
  const filtro = sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`;
  return pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: filtro,
    withCheck: filtro,
  });
};

export const eventosAoVivo = pgTable.withRLS(
  "eventos_ao_vivo",
  {
    empresaId: empresa(),
    id: text("id").$type<EventoAoVivoId>().notNull(),
    titulo: text("titulo").notNull(),
    inicio: instante("inicio").notNull(),
    duracaoMinutos: integer("duracao_minutos").notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    modalidade: text("modalidade").$type<ModalidadeEvento>().notNull(),
    local: text("local").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.id] }),
    index("ev_ao_vivo_por_agenda").on(t.empresaId, t.inicio, t.id),
    isolamento("eventos_ao_vivo_por_empresa", t),
  ],
);

export const sessoesAoVivo = pgTable.withRLS(
  "sessoes_ao_vivo",
  {
    empresaId: empresa(),
    id: text("id").$type<SessaoId>().notNull(),
    eventoId: text("evento_id").$type<EventoAoVivoId>().notNull(),
    titulo: text("titulo").notNull(),
    inicio: instante("inicio").notNull(),
    fim: instante("fim").notNull(),
    modalidade: text("modalidade").$type<ModalidadeEvento>().notNull(),
    sala: text("sala"),
    link: text("link"),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    cursoId: text("curso_id").$type<CursoId>().notNull(),
    aulaId: text("aula_id").$type<AulaId>().notNull(),
    gravacaoId: text("gravacao_id").$type<ArquivoMidiaId>(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.id] }),
    foreignKey({
      name: "sessao_do_evento",
      columns: [t.empresaId, t.eventoId],
      foreignColumns: [eventosAoVivo.empresaId, eventosAoVivo.id],
    }),
    index("sessoes_por_evento_e_inicio").on(
      t.empresaId,
      t.eventoId,
      t.inicio,
      t.id,
    ),
    check("sessao_janela_valida", sql`${t.inicio} < ${t.fim}`),
    check(
      "sessao_meios_da_modalidade",
      sql`(
    (${t.modalidade} = 'online' and ${t.sala} is null and ${t.link} is not null) or
    (${t.modalidade} = 'presencial' and ${t.sala} is not null and ${t.link} is null) or
    (${t.modalidade} = 'hibrido' and ${t.sala} is not null and ${t.link} is not null)
  )`,
    ),
    isolamento("sessoes_ao_vivo_por_empresa", t),
  ],
);

export const inscricoesAoVivo = pgTable.withRLS(
  "inscricoes_ao_vivo",
  {
    empresaId: empresa(),
    eventoId: text("evento_id").$type<EventoAoVivoId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    confirmadoEm: instante("confirmado_em").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.eventoId, t.usuarioId] }),
    foreignKey({
      name: "inscricao_do_evento",
      columns: [t.empresaId, t.eventoId],
      foreignColumns: [eventosAoVivo.empresaId, eventosAoVivo.id],
    }),
    isolamento("inscricoes_ao_vivo_por_empresa", t),
  ],
);

export const ingressosAoVivo = pgTable.withRLS(
  "ingressos_ao_vivo",
  {
    empresaId: empresa(),
    eventoId: text("evento_id").$type<EventoAoVivoId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    codigoQr: uuid("codigo_qr").$type<CodigoQr>().notNull(),
    credenciadoEm: instante("credenciado_em"),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.eventoId, t.usuarioId] }),
    foreignKey({
      name: "ingresso_da_inscricao",
      columns: [t.empresaId, t.eventoId, t.usuarioId],
      foreignColumns: [
        inscricoesAoVivo.empresaId,
        inscricoesAoVivo.eventoId,
        inscricoesAoVivo.usuarioId,
      ],
    }),
    unique("ingresso_codigo_unico_na_empresa").on(t.empresaId, t.codigoQr),
    isolamento("ingressos_ao_vivo_por_empresa", t),
  ],
);

export const presencasAoVivo = pgTable.withRLS(
  "presencas_ao_vivo",
  {
    empresaId: empresa(),
    sessaoId: text("sessao_id").$type<SessaoId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    registradaEm: instante("registrada_em").notNull(),
    origem: text("origem").$type<OrigemPresenca>().notNull(),
    duracaoSegundos: integer("duracao_segundos"),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.sessaoId, t.usuarioId] }),
    foreignKey({
      name: "presenca_da_sessao",
      columns: [t.empresaId, t.sessaoId],
      foreignColumns: [sessoesAoVivo.empresaId, sessoesAoVivo.id],
    }),
    index("presencas_por_titular").on(t.empresaId, t.usuarioId, t.registradaEm),
    isolamento("presencas_ao_vivo_por_empresa", t),
  ],
);
