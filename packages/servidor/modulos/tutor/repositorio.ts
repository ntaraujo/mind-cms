import {
  apresentarTrechoTutor,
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
import { and, asc, cosineDistance, eq, ne, sql } from "drizzle-orm";
import { Effect } from "effect";

import {
  ServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { FalhaFronteiraTutor } from "./fluxo";
import {
  ConversaTutorNaoEncontrada,
  RespostaTutorNaoEncontrada,
  type AutorizacaoIndiceTutor,
  type AgendamentoRetencaoTutor,
  type ArmazenamentoTutorPorta,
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
              ne(tutorPublicacoes.transcricao, "indisponivel"),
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

const autorizarIndice = (
  { consultas }: TransacaoComContexto,
  autorizacao: AutorizacaoIndiceTutor,
) =>
  consultas.execute(sql`select
          set_config('app.tutor_aulas_autorizadas', ${JSON.stringify(autorizacao.versoesAulaPorId)}, true),
          set_config('app.tutor_documentos_autorizados', ${JSON.stringify(autorizacao.versoesDocumentoPorId)}, true)`);

const tituloDaAulaAberta = (
  { consultas }: TransacaoComContexto,
  aulaAberta: AulaId | null,
) =>
  Effect.gen(function* () {
    if (aulaAberta === null) return null;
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
    return aula === undefined ? null : aula.fonte.titulo;
  });

export const buscarTrechos = (
  contexto: ContextoAutenticado,
  autorizacao: AutorizacaoIndiceTutor,
  vetor: number[],
  aulaAberta: AulaId | null,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* autorizarIndice(transacao, autorizacao);
        const proximos = yield* transacao.consultas
          .select({ fonte: tutorTrechos.fonte })
          .from(tutorTrechos)
          .orderBy(cosineDistance(tutorTrechos.vetor, vetor))
          .limit(8);
        return {
          fontes: proximos.map(({ fonte }) => fonte),
          aulaAberta: yield* tituloDaAulaAberta(transacao, aulaAberta),
        };
      }),
    );
  });

/**
 * O catálogo liberado para a pessoa, fonte por fonte e na ordem do texto,
 * até `limite` trechos: quem chama pede um a mais para saber se passou.
 */
export const listarTrechos = (
  contexto: ContextoAutenticado,
  autorizacao: AutorizacaoIndiceTutor,
  aulaAberta: AulaId | null,
  limite: number,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* autorizarIndice(transacao, autorizacao);
        const trechos = yield* transacao.consultas
          .select({ fonte: tutorTrechos.fonte })
          .from(tutorTrechos)
          .orderBy(
            asc(tutorTrechos.tipo),
            asc(tutorTrechos.fonteId),
            asc(tutorTrechos.ordem),
          )
          .limit(limite);
        return {
          fontes: trechos.map(({ fonte }) => fonte),
          aulaAberta: yield* tituloDaAulaAberta(transacao, aulaAberta),
        };
      }),
    );
  });

export const buscarCursosPorVetor = (
  contexto: ContextoAutenticado,
  autorizacao: AutorizacaoIndiceTutor,
  vetor: number[],
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const { consultas } = transacao;
        yield* autorizarIndice(transacao, autorizacao);
        return yield* consultas
          .select({
            cursoId: tutorTrechos.cursoId,
            aulaId: tutorTrechos.fonteId,
          })
          .from(tutorTrechos)
          .where(eq(tutorTrechos.tipo, "aula"))
          .orderBy(
            cosineDistance(tutorTrechos.vetor, vetor),
            asc(tutorTrechos.cursoId),
          );
      }),
    );
  });

export const gravarResposta = (
  contexto: ContextoAutenticado,
  resposta: RespostaMascarada,
  retencao: Parameters<ArmazenamentoTutorPorta["gravarResposta"]>[2],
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
    const gravar = banco.executar(contexto, ({ consultas, registrarEvento }) =>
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
      }),
    );
    if (retencao.tipo === "nova" && expiraEm !== null) {
      const agenda = yield* Effect.uninterruptibleMask((restaurar) =>
        restaurar(gravar).pipe(
          Effect.andThen(() =>
            retencao
              .agendar({
                empresaId: contexto.empresaId,
                usuarioId: contexto.usuarioId,
                conversaId,
                expiraEm,
              })
              .pipe(
                Effect.interruptible,
                Effect.timeout("15 seconds"),
                Effect.match({
                  onFailure: (erro) => {
                    const causa =
                      erro._tag === "TimeoutError"
                        ? new FalhaFronteiraTutor({
                            fronteira: "retencao",
                            causa: erro,
                          })
                        : erro;
                    retencao.relatarFalha(evento.id, causa);
                    return { situacao: "falhou" as const, eventoId: evento.id, causa };
                  },
                  onSuccess: () => ({ situacao: "agendada" as const }),
                }),
              ),
          ),
        ),
      );
      return { conversaId, respostaId, agenda };
    }
    yield* gravar;
    return { conversaId, respostaId, agenda: { situacao: "nao_necessaria" as const } };
  });

export const lerHistoricoTutor = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const linhas = yield* banco.executar(
      contexto,
      ({ consultas, registrarEvento }) =>
        Effect.gen(function* () {
          yield* registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "auditoria.registro_solicitado",
            versao: 1,
            empresa: contexto.empresaId,
            ocorridoEm: new Date().toISOString(),
            payload: {
              usuarioId: contexto.usuarioId,
              acao: "leitura_sensivel",
              recurso: "tutor.historico",
            },
          });
          return yield* consultas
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
            );
        }),
    );
    const porConversa = new Map<ConversaTutorId, RespostaHistoricoTutor[]>();
    for (const resposta of linhas) {
      const { conversaId } = resposta;
      const item = {
        id: resposta.id,
        pergunta: resposta.pergunta,
        trechos: resposta.trechos.map(apresentarTrechoTutor),
        desfecho: resposta.desfecho,
        avaliacao: resposta.avaliacao,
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
      Effect.gen(function* () {
        const [conversa] = yield* consultas
          .delete(tutorConversas)
          .where(eq(tutorConversas.id, id))
          .returning({ id: tutorConversas.id });
        if (conversa === undefined) {
          return yield* Effect.fail(new ConversaTutorNaoEncontrada());
        }
      }),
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
  transacao: TransacaoComContexto,
  evento: Extract<
    EventoDominio,
    { tipo: "aula.publicada" | "documento_apoio.publicado" }
  >,
  lerAtual: Effect.Effect<
    {
      readonly chave: IndicePublicacaoTutor;
      readonly carregar: (
        pendentes:
          typeof tutorPublicacoes.$inferInsert.falhasTranscricao | null,
      ) => Effect.Effect<
        {
          readonly material: A;
          readonly transcricao: typeof tutorPublicacoes.$inferInsert.transcricao;
          readonly falhasTranscricao: typeof tutorPublicacoes.$inferInsert.falhasTranscricao;
        },
        E,
        R
      >;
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
    const { consultas } = transacao;
    const tipo: FonteTutor["tipo"] =
      evento.tipo === "aula.publicada" ? "aula" : "documento";
    const fonteId =
      evento.tipo === "aula.publicada"
        ? evento.payload.aulaId
        : evento.payload.documentoId;
    yield* consultas.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["mind.tutor.indexacao", tipo, fonteId])}, 0))`,
    );
    yield* consultas.execute(sql`select
            set_config('app.tutor_indexar_ator', ${"tutor"}, true),
            set_config('app.tutor_indexar_fato', ${evento.tipo}, true),
            set_config('app.tutor_indexar_evento', ${evento.id}, true),
            set_config('app.tutor_indexar_tipo', ${tipo}, true),
            set_config('app.tutor_indexar_fonte', ${fonteId}, true)`);
    const { chave, carregar } = yield* lerAtual;
    const { versaoId, cursoId } = chave;
    const [existente] = yield* consultas
      .select({
        versaoId: tutorPublicacoes.versaoId,
        transcricao: tutorPublicacoes.transcricao,
        falhasTranscricao: tutorPublicacoes.falhasTranscricao,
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
      existente.transcricao !== "indisponivel"
    )
      return { estado: "ja_processada_ou_substituida" } as const;
    const mesmaVersao =
      existente !== undefined && existente.versaoId === versaoId;
    const { material, transcricao, falhasTranscricao } = yield* carregar(
      mesmaVersao ? existente.falhasTranscricao : null,
    );
    const preparada = yield* preparar(material);
    const anteriores = mesmaVersao
      ? yield* consultas
          .select({ fonte: tutorTrechos.fonte, vetor: tutorTrechos.vetor })
          .from(tutorTrechos)
          .where(
            and(
              eq(tutorTrechos.tipo, tipo),
              eq(tutorTrechos.fonteId, fonteId),
              eq(tutorTrechos.versaoId, versaoId),
            ),
          )
      : [];
    const trechos = [...anteriores, ...preparada];
    yield* consultas
      .insert(tutorPublicacoes)
      .values({
        tipo,
        fonteId,
        versaoId,
        transcricao,
        falhasTranscricao,
      })
      .onConflictDoUpdate({
        target: [tutorPublicacoes.tipo, tutorPublicacoes.fonteId],
        set: {
          versaoId,
          transcricao,
          falhasTranscricao,
        },
      });
    yield* consultas
      .delete(tutorTrechos)
      .where(
        and(eq(tutorTrechos.tipo, tipo), eq(tutorTrechos.fonteId, fonteId)),
      );
    if (trechos.length > 0) {
      yield* consultas.insert(tutorTrechos).values(
        trechos.map(
          ({ fonte, vetor }, ordem) =>
            ({
              tipo,
              fonteId,
              versaoId,
              ordem,
              cursoId,
              fonte,
              vetor,
            }) satisfies typeof tutorTrechos.$inferInsert,
        ),
      );
    }
    return {
      estado: "texto_indexado",
      trechos: trechos.length,
      transcricao,
      material,
    } as const;
  }).pipe(
    Effect.tap(() =>
      transacao.consultas.execute(sql`select
        set_config('app.tutor_indexar_ator', ${""}, true),
        set_config('app.tutor_indexar_fato', ${""}, true),
        set_config('app.tutor_indexar_evento', ${""}, true),
        set_config('app.tutor_indexar_tipo', ${""}, true),
        set_config('app.tutor_indexar_fonte', ${""}, true)`),
    ),
  );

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
        }).pipe(Effect.timeout("30 seconds")),
    );
  });
