import {
  eventoDominioIdSchema,
  type Certificado,
  type ContextoAutenticado,
  type EventoDominio,
} from "@mind/contrato";
import { and, desc, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  certificados,
  conclusoes,
  matriculas,
  metasSemanais,
  progressoAulas,
  reflexoes,
  selosPublicos,
} from "./banco";

type FatiaEvento<
  E = Extract<
    EventoDominio,
    {
      tipo:
        | "matricula.criada"
        | "aula.iniciada"
        | "aula.concluida"
        | "curso.concluido"
        | "trilha.concluida"
        | "reflexao.enviada"
        | "certificado.emitido";
    }
  >,
> = E extends EventoDominio ? Pick<E, "tipo" | "payload"> : never;

const certificadoPublico = (
  registro: typeof certificados.$inferSelect,
): Certificado => ({
  ...registro.alvo,
  id: registro.id,
  codigoSelo: registro.codigoSelo,
  emitidoEm: registro.emitidoEm.toISOString(),
});

export const repositorioProgresso = (
  { consultas: db, registrarEvento }: TransacaoComContexto,
  { empresaId, usuarioId }: ContextoAutenticado,
) => {
  const titular = { empresaId, usuarioId };
  const doTitular = (
    tabela:
      | typeof matriculas
      | typeof progressoAulas
      | typeof conclusoes
      | typeof certificados
      | typeof metasSemanais
      | typeof reflexoes,
  ) => and(eq(tabela.empresaId, empresaId), eq(tabela.usuarioId, usuarioId));
  return {
    titular,
    // Conclusões simultâneas no mesmo curso ou jornada veem o commit predecessor.
    serializarComandos: () =>
      Effect.gen(function* () {
        yield* db.execute(sql`select set_config('lock_timeout', '5s', true)`);
        yield* db.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["progresso", empresaId, usuarioId])}, 0))`,
        );
      }),
    emitir: (agora: Date, fato: FatiaEvento) =>
      registrarEvento({
        ...fato,
        id: eventoDominioIdSchema.parse(crypto.randomUUID()),
        empresa: empresaId,
        ocorridoEm: agora.toISOString(),
        versao: 1,
      }),
    listarMatriculas: () =>
      db.select().from(matriculas).where(doTitular(matriculas)),
    listarAulas: () =>
      db.select().from(progressoAulas).where(doTitular(progressoAulas)),
    listarConclusoes: () =>
      db.select().from(conclusoes).where(doTitular(conclusoes)),
    listarReflexoes: () =>
      db
        .select({
          id: reflexoes.id,
          aulaId: reflexoes.aulaId,
          cursoId: reflexoes.cursoId,
          pergunta: reflexoes.pergunta,
          texto: reflexoes.textoMascarado,
          enviadaEm: reflexoes.enviadaEm,
        })
        .from(reflexoes)
        .where(doTitular(reflexoes))
        .orderBy(desc(reflexoes.enviadaEm))
        .pipe(
          Effect.map((registros) =>
            registros.map((reflexao) => ({
              ...reflexao,
              enviadaEm: reflexao.enviadaEm.toISOString(),
            })),
          ),
        ),
    listarCertificados: () =>
      db
        .select()
        .from(certificados)
        .where(doTitular(certificados))
        .orderBy(desc(certificados.emitidoEm))
        .pipe(Effect.map((registros) => registros.map(certificadoPublico))),
    lerMeta: () =>
      db
        .select()
        .from(metasSemanais)
        .where(doTitular(metasSemanais))
        .limit(1)
        .pipe(Effect.map(([meta]) => meta)),
    inserirMatricula: (matricula: typeof matriculas.$inferInsert) =>
      db.insert(matriculas).values(matricula),
    concluirMatricula: (
      matricula: typeof matriculas.$inferSelect,
      agora: Date,
    ) =>
      db
        .update(matriculas)
        .set({ situacao: "concluida", concluidaEm: agora })
        .where(eq(matriculas.id, matricula.id)),
    gravarAvanco: (aula: typeof progressoAulas.$inferInsert) =>
      db
        .insert(progressoAulas)
        .values(aula)
        .onConflictDoUpdate({
          target: [
            progressoAulas.empresaId,
            progressoAulas.usuarioId,
            progressoAulas.aulaId,
          ],
          set: {
            situacao: aula.situacao,
            posicaoAtualSegundos: aula.posicaoAtualSegundos,
            tempoAssistidoSegundos: aula.tempoAssistidoSegundos,
            trechosAssistidos: aula.trechosAssistidos,
            duracaoTotalSegundos: aula.duracaoTotalSegundos,
            atualizadaEm: aula.atualizadaEm,
            concluidaEm: aula.concluidaEm,
          },
        }),
    inserirConclusao: (conclusao: typeof conclusoes.$inferInsert) =>
      db.insert(conclusoes).values(conclusao),
    emitirCertificado: (
      certificado: typeof certificados.$inferInsert,
      selo: typeof selosPublicos.$inferInsert,
    ) =>
      Effect.gen(function* () {
        yield* db.insert(certificados).values(certificado);
        yield* db.insert(selosPublicos).values(selo);
      }),
    inserirReflexao: (reflexao: typeof reflexoes.$inferInsert) =>
      db.insert(reflexoes).values(reflexao),
    gravarMeta: (meta: typeof metasSemanais.$inferInsert) =>
      db
        .insert(metasSemanais)
        .values(meta)
        .onConflictDoUpdate({
          target: [metasSemanais.empresaId, metasSemanais.usuarioId],
          set: {
            metaAulasPorSemana: meta.metaAulasPorSemana,
            atualizadaEm: meta.atualizadaEm,
          },
        }),
  };
};
