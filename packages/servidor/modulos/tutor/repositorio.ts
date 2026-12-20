import {
  conversaTutorIdSchema,
  eventoDominioIdSchema,
  respostaTutorIdSchema,
  usuarioIdSchema,
  type AulaId,
  type AvaliacaoTutor,
  type ContextoAutenticado,
  type ConversaTutor,
  type ConversaTutorId,
  type CursoId,
  type DesfechoTutor,
  type EventoDominio,
  type FonteTutor,
  type RespostaHistoricoTutor,
  type RespostaTutorId,
  type VersaoAulaPublicadaRef,
  type TrechoRespostaTutor,
} from "@mind/contrato";
import { and, asc, cosineDistance, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco, type ContextoBanco } from "../../src/banco/servico";
import type { FalhaPublicacaoEventos } from "../../src/eventos/publicador";
import {
  ConversaTutorNaoEncontrada,
  RespostaTutorNaoEncontrada,
  type AutorizacaoIndiceTutor,
  type AgendamentoRetencaoTutor,
  type AutorizacaoConfirmacaoIndexacaoTutor,
} from "./portas";
import {
  tutorAvaliacoes,
  tutorConversas,
  tutorPublicacoes,
  tutorRespostas,
  tutorTrechos,
} from "./schema";

export interface IndicePublicacaoTutor {
  readonly tipo: FonteTutor["tipo"];
  readonly fonteId: string;
  readonly versaoId: string;
  readonly cursoId: CursoId | null;
}

export const confirmarIndexacaoAula = (
  autorizacao: AutorizacaoConfirmacaoIndexacaoTutor,
  { aulaId, versaoId }: VersaoAulaPublicadaRef,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(autorizacao.contexto, ({ consultas }) =>
      Effect.gen(function* () {
        yield* consultas.execute(sql`select
          set_config('app.escopo', ${"tutor-confirmacao-plataforma"}, true),
          set_config('app.tutor_confirmar_aula', ${aulaId}, true),
          set_config('app.tutor_confirmar_versao', ${versaoId}, true)`);
        const [publicacao] = yield* consultas
          .select({ versaoId: tutorPublicacoes.versaoId })
          .from(tutorPublicacoes)
          .where(
            and(
              eq(tutorPublicacoes.tipo, "aula"),
              eq(tutorPublicacoes.fonteId, aulaId),
              eq(tutorPublicacoes.versaoId, versaoId),
              eq(tutorPublicacoes.transcricao, "nao_necessaria"),
            ),
          )
          .limit(1);
        return {
          situacao: publicacao === undefined ? "nao_confirmada" : "indexada",
        } as const;
      }),
    );
  });

interface RespostaMascarada {
  readonly pergunta: string;
  readonly trechos: readonly TrechoRespostaTutor[];
  readonly desfecho: DesfechoTutor;
  readonly latenciaMs: number;
}

type ResultadoGravacao =
  | { readonly notificacao: "publicada" }
  | {
      readonly notificacao: "falhou";
      readonly causa: FalhaPublicacaoEventos;
    };

const temaEvento = (resposta: RespostaMascarada) => {
  if (resposta.desfecho !== "resposta") {
    return resposta.desfecho;
  }
  return resposta.trechos.some((trecho) =>
    trecho.fontes.some((fonte) => fonte.tipo === "aula"),
  )
    ? "aulas"
    : "documentos_de_apoio";
};

/** Forma local das autorizações que as políticas RLS leem da transação. */
export const buscarTrechos = (
  contexto: ContextoAutenticado,
  autorizacao: AutorizacaoIndiceTutor,
  vetor: number[],
  aulaAberta: AulaId | null,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, ({ consultas }) =>
      Effect.gen(function* () {
        yield* consultas.execute(sql`select
          set_config('app.tutor_aulas_autorizadas', ${JSON.stringify(autorizacao.versoesAulaPorId)}, true),
          set_config('app.tutor_documentos_autorizados', ${JSON.stringify(autorizacao.versoesDocumentoPorId)}, true)`);
        const proximos = yield* consultas
          .select({ fonte: tutorTrechos.fonte })
          .from(tutorTrechos)
          .orderBy(cosineDistance(tutorTrechos.vetor, vetor))
          .limit(8);
        if (aulaAberta === null) {
          return {
            fontes: proximos.map(({ fonte }) => fonte),
            aulaAberta: null,
          };
        }
        const [aula] = yield* consultas
          .select({ fonte: tutorTrechos.fonte })
          .from(tutorTrechos)
          .where(
            and(
              eq(tutorTrechos.tipo, "aula"),
              eq(tutorTrechos.fonteId, aulaAberta),
            ),
          )
          .limit(1);
        return {
          fontes: proximos.map(({ fonte }) => fonte),
          aulaAberta: aula === undefined ? null : aula.fonte.titulo,
        };
      }),
    );
  });

type RetencaoParaGravar<E> =
  | { readonly tipo: "existente"; readonly conversaId: ConversaTutorId }
  | {
      readonly tipo: "nova";
      readonly retencaoMs: number;
      readonly agendar: (
        registro: AgendamentoRetencaoTutor,
      ) => Effect.Effect<void, E>;
    };

export const gravarResposta = <E>(
  contexto: ContextoAutenticado,
  resposta: RespostaMascarada,
  retencao: RetencaoParaGravar<E>,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const conversaId =
      retencao.tipo === "nova"
        ? conversaTutorIdSchema.parse(crypto.randomUUID())
        : retencao.conversaId;
    const respostaId = respostaTutorIdSchema.parse(crypto.randomUUID());
    const agora = new Date().toISOString();
    const expiraEm =
      retencao.tipo === "nova"
        ? new Date(Date.parse(agora) + retencao.retencaoMs).toISOString()
        : null;
    if (retencao.tipo === "nova" && expiraEm !== null) {
      yield* retencao.agendar({
        empresaId: contexto.empresaId,
        usuarioId: contexto.usuarioId,
        conversaId,
        expiraEm,
      });
    }
    const evento = {
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      empresa: contexto.empresaId,
      tipo: "tutor.respondido",
      versao: 1,
      ocorridoEm: agora,
      payload: {
        tema: temaEvento(resposta),
        teveFonte: resposta.trechos.some((trecho) => trecho.fontes.length > 0),
        latenciaMs: resposta.latenciaMs,
      },
    } satisfies EventoDominio;
    const resultado = yield* banco
      .executar(contexto, ({ consultas, registrarEvento }) =>
        Effect.gen(function* () {
          const dono = {
            empresaId: contexto.empresaId,
            usuarioId: contexto.usuarioId,
          };
          if (expiraEm !== null) {
            yield* consultas.insert(tutorConversas).values({
              ...dono,
              id: conversaId,
              criadaEm: agora,
              expiraEm,
            });
          } else {
            const [existente] = yield* consultas
              .select({ id: tutorConversas.id })
              .from(tutorConversas)
              .where(eq(tutorConversas.id, conversaId));
            if (existente === undefined) {
              return yield* Effect.fail(new ConversaTutorNaoEncontrada());
            }
          }
          yield* consultas.insert(tutorRespostas).values({
            ...dono,
            id: respostaId,
            conversaId,
            pergunta: resposta.pergunta,
            trechos: resposta.trechos,
            respondidaEm: agora,
            desfecho: resposta.desfecho,
          });
          yield* registrarEvento(evento);
          return { notificacao: "publicada" } satisfies ResultadoGravacao;
        }),
      )
      .pipe(
        Effect.catchTag("FalhaPublicacaoEventos", (causa) =>
          Effect.succeed({
            notificacao: "falhou",
            causa,
          } satisfies ResultadoGravacao),
        ),
      );
    return { conversaId, respostaId, resultado };
  });

export const lerHistoricoTutor = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const linhas = yield* banco.executar(contexto, ({ consultas }) =>
      consultas
        .select({
          conversaId: tutorConversas.id,
          id: tutorRespostas.id,
          pergunta: tutorRespostas.pergunta,
          trechos: tutorRespostas.trechos,
          desfecho: tutorRespostas.desfecho,
          respondidaEm: tutorRespostas.respondidaEm,
          avaliacao: tutorAvaliacoes.avaliacao,
        })
        .from(tutorConversas)
        .innerJoin(
          tutorRespostas,
          and(
            eq(tutorRespostas.conversaId, tutorConversas.id),
            eq(tutorRespostas.empresaId, tutorConversas.empresaId),
            eq(tutorRespostas.usuarioId, tutorConversas.usuarioId),
          ),
        )
        .leftJoin(
          tutorAvaliacoes,
          and(
            eq(tutorAvaliacoes.respostaId, tutorRespostas.id),
            eq(tutorAvaliacoes.empresaId, tutorRespostas.empresaId),
            eq(tutorAvaliacoes.usuarioId, tutorRespostas.usuarioId),
          ),
        )
        .orderBy(
          asc(tutorConversas.criadaEm),
          asc(tutorRespostas.respondidaEm),
        ),
    );
    const porConversa = new Map<ConversaTutorId, RespostaHistoricoTutor[]>();
    for (const { conversaId, ...resposta } of linhas) {
      const item = {
        ...resposta,
        respondidaEm: new Date(resposta.respondidaEm).toISOString(),
      };
      const existentes = porConversa.get(conversaId);
      if (existentes === undefined) porConversa.set(conversaId, [item]);
      else existentes.push(item);
    }
    return [...porConversa].map(
      ([id, respostas]) => ({ id, respostas }) satisfies ConversaTutor,
    );
  });

export const apagarConversaTutor = (
  contexto: ContextoAutenticado,
  id: ConversaTutorId,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, ({ consultas }) =>
      consultas.delete(tutorConversas).where(eq(tutorConversas.id, id)),
    );
  });

export const avaliarRespostaTutor = (
  contexto: ContextoAutenticado,
  respostaId: RespostaTutorId,
  avaliacao: AvaliacaoTutor,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, ({ consultas }) =>
      Effect.gen(function* () {
        const [resposta] = yield* consultas
          .select({ id: tutorRespostas.id })
          .from(tutorRespostas)
          .where(eq(tutorRespostas.id, respostaId))
          .for("key share");
        if (resposta === undefined) {
          return yield* Effect.fail(new RespostaTutorNaoEncontrada());
        }
        yield* consultas
          .insert(tutorAvaliacoes)
          .values({
            empresaId: contexto.empresaId,
            usuarioId: contexto.usuarioId,
            respostaId,
            avaliacao,
          })
          .onConflictDoUpdate({
            target: [
              tutorAvaliacoes.empresaId,
              tutorAvaliacoes.usuarioId,
              tutorAvaliacoes.respostaId,
            ],
            set: { avaliacao },
          });
      }),
    );
  });

export const indexarPublicacao = <E, R, E2, R2, A>(
  contexto: ContextoBanco,
  fonte: Pick<IndicePublicacaoTutor, "tipo" | "fonteId">,
  lerAtual: Effect.Effect<
    {
      readonly chave: IndicePublicacaoTutor;
      readonly material: A;
      readonly transcricao: typeof tutorPublicacoes.$inferInsert.transcricao;
    },
    E,
    R
  >,
  preparar: (
    material: A,
  ) => Effect.Effect<
    readonly { readonly fonte: FonteTutor; readonly vetor: number[] }[],
    E2,
    R2
  >,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, ({ consultas }) =>
      Effect.gen(function* () {
        const { tipo, fonteId } = fonte;
        yield* consultas.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["mind.tutor.indexacao", tipo, fonteId])}, 0))`,
        );
        yield* consultas.execute(sql`select
            set_config('app.tutor_indexar_tipo', ${tipo}, true),
            set_config('app.tutor_indexar_fonte', ${fonteId}, true)`);
        const { chave, material, transcricao } = yield* lerAtual;
        const { versaoId, cursoId } = chave;
        const [existente] = yield* consultas
          .select({
            versaoId: tutorPublicacoes.versaoId,
            transcricao: tutorPublicacoes.transcricao,
          })
          .from(tutorPublicacoes)
          .where(
            and(
              eq(tutorPublicacoes.tipo, tipo),
              eq(tutorPublicacoes.fonteId, fonteId),
            ),
          );
        if (
          existente !== undefined &&
          existente.versaoId === versaoId &&
          existente.transcricao === "nao_necessaria"
        )
          return { estado: "ja_processada_ou_substituida" } as const;
        const preparada = yield* preparar(material);
        yield* consultas
          .insert(tutorPublicacoes)
          .values({
            tipo,
            fonteId,
            versaoId,
            transcricao,
          })
          .onConflictDoUpdate({
            target: [tutorPublicacoes.tipo, tutorPublicacoes.fonteId],
            set: { versaoId, transcricao },
          });
        yield* consultas
          .delete(tutorTrechos)
          .where(
            and(eq(tutorTrechos.tipo, tipo), eq(tutorTrechos.fonteId, fonteId)),
          );
        if (preparada.length > 0) {
          yield* consultas.insert(tutorTrechos).values(
            preparada.map(({ fonte, vetor }, ordem) => ({
              tipo,
              fonteId,
              versaoId,
              ordem,
              cursoId,
              fonte,
              vetor,
            })),
          );
        }
        return {
          estado: "texto_indexado",
          trechos: preparada.length,
          transcricao,
        } as const;
      }),
    );
  });

const usuarioSistema = usuarioIdSchema.parse("sistema");

export const apagarConversaExpirada = (registro: AgendamentoRetencaoTutor) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(
      { empresaId: registro.empresaId, usuarioId: usuarioSistema },
      ({ consultas }) =>
        Effect.gen(function* () {
          yield* consultas.execute(sql`select
          set_config('app.tutor_expirar_usuario', ${registro.usuarioId}, true),
          set_config('app.tutor_expirar_conversa', ${registro.conversaId}, true),
          set_config('app.tutor_expirar_prazo', ${registro.expiraEm}, true)`);
          yield* consultas
            .delete(tutorConversas)
            .where(
              and(
                eq(tutorConversas.id, registro.conversaId),
                eq(tutorConversas.usuarioId, registro.usuarioId),
                eq(tutorConversas.expiraEm, registro.expiraEm),
              ),
            );
        }),
    );
  });
