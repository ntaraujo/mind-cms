import {
  matriculaIdSchema,
  cursoIdSchema,
  reflexaoIdSchema,
  type CursoId,
  type ProgressoAula,
  type ParticipantesDemonstracao,
  type HistoricoIndividualDemonstracao,
  type TrechoAssistido,
} from "@mind/contrato";
import {
  planejarAulaDemonstracao,
  planejarCursosDemonstracao,
  projetarFatosProgressoIndividual,
  type montarMarcosPublicacaoDemonstracao,
} from "./plano-progresso";
import type {
  aulas as aulasPersistidas,
  matriculas,
  reflexoes,
} from "../../servidor/modulos/progresso/schema";

import { Data, Effect } from "effect";

import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";
import type { montarAgendaLumen } from "./agenda";

/** O histórico individual cita um curso que a publicação não tem. */
export class CursoHistoricoAusente extends Data.TaggedError(
  "CursoHistoricoAusente",
)<{ readonly cursoId: CursoId }> {}

/** Uma reflexão do histórico individual cita uma aula fora do curso. */
export class AulaReflexaoAusente extends Data.TaggedError(
  "AulaReflexaoAusente",
)<{ readonly cursoSlug: string; readonly aula: number }> {}

type Publicacao = Effect.Success<ReturnType<typeof mapearAcervoParaPublicacao>>;

/** Aulas publicadas do curso, na ordem da topologia, com a versão publicada. */
const aulasPublicadasDoCurso = (publicacao: Publicacao, cursoId: CursoId) =>
  publicacao.modulosPublicados
    .filter((modulo) => modulo.cursoId === cursoId)
    .sort((a, b) => a.posicao - b.posicao)
    .flatMap((modulo) =>
      publicacao.aulasTopologiaPublicada
        .filter((aula) => aula.moduloId === modulo.id)
        .sort((a, b) => a.posicao - b.posicao),
    )
    .flatMap(({ aulaId }) =>
      publicacao.aulasPublicadas
        .filter((publicada) => publicada.aulaId === aulaId)
        .flatMap((publicada) =>
          publicacao.versoesAula.filter(
            (versao) => versao.id === publicada.versaoId,
          ),
        )
        .map((versao) => ({ aulaId, dados: versao.dados })),
    );

export const montarProgressoDemonstracao = (
  referencia: Date,
  publicacao: Publicacao,
  agenda: ReturnType<typeof montarAgendaLumen>,
  participantesDemonstracao: ParticipantesDemonstracao,
  turmaDemonstracao: ParticipantesDemonstracao,
  historicoIndividual: HistoricoIndividualDemonstracao,
  marcos: ReturnType<typeof montarMarcosPublicacaoDemonstracao>,
) => {
  const lumen = participantesDemonstracao.filter(
    ({ empresaId }) => empresaId === "empresa-lumen",
  );
  const ponte = participantesDemonstracao.filter(
    ({ empresaId }) => empresaId === "empresa-ponte",
  );
  const concluintes = new Set(
    turmaDemonstracao.map(({ membro }) => membro.usuarioId),
  );

  const montarGrupo = (participantes: typeof participantesDemonstracao) =>
    participantes.flatMap(({ empresaId, membro }) => {
      const concluiuJornada = concluintes.has(membro.usuarioId);
      const cursosDaPessoa = planejarCursosDemonstracao(
        empresaId,
        concluiuJornada,
        referencia,
      );
      return cursosDaPessoa.map(
        ({
          slug,
          indiceCurso,
          cursoId,
          jornadaId,
          matriculadoEm,
          concluidaEm: conclusaoPlanejada,
        }) => {
          const matriculaId = matriculaIdSchema.parse(
            `matricula-${empresaId}-${membro.usuarioId}-${slug}`,
          );
          const aulas = aulasPublicadasDoCurso(publicacao, cursoId).map(
            ({ aulaId, dados }, indiceAula) => {
              const presenca = agenda.presencas.find(
                (item) =>
                  item.empresaId === empresaId &&
                  item.usuarioId === membro.usuarioId &&
                  agenda.sessoes.some(
                    (sessao) =>
                      sessao.aulaId === aulaId &&
                      sessao.id === item.presenca.sessaoId,
                  ),
              );
              const marco = marcos.find((item) => item.aulaId === aulaId);
              const {
                concluida,
                iniciada,
                data,
                iniciadaEm,
                concluidaEm: aulaConcluidaEm,
              } = planejarAulaDemonstracao(
                referencia,
                indiceCurso,
                indiceAula,
                concluiuJornada,
                dados.tipo === "ao_vivo",
                presenca === undefined ? null : presenca.presenca.registradaEm,
                marco === undefined ? null : marco.publicadaEm,
              );
              const situacao = concluida
                ? "concluida"
                : iniciada
                  ? "em_andamento"
                  : "nao_iniciada";
              const progresso: ProgressoAula =
                dados.tipo === "video"
                  ? {
                      tipo: "video",
                      aulaId,
                      situacao,
                      posicaoSegundos: concluida
                        ? dados.blocos
                            .filter((bloco) => bloco.tipo === "video")
                            .reduce(
                              (total, video) => total + video.duracaoSegundos,
                              0,
                            )
                        : 0,
                      fracaoAssistida: concluida ? 1 : 0,
                      fracaoParaConcluir: 0.8,
                    }
                  : { tipo: dados.tipo, aulaId, situacao };
              const trechos: readonly TrechoAssistido[] =
                progresso.tipo === "video" && concluida
                  ? [
                      {
                        inicioSegundos: 0,
                        fimSegundos: progresso.posicaoSegundos,
                      },
                    ]
                  : [];
              return {
                progresso,
                iniciadaEm,
                concluidaEm: aulaConcluidaEm,
                trechos,
                linha: iniciada
                  ? ({
                      empresaId,
                      usuarioId: membro.usuarioId,
                      matriculaId,
                      cursoId,
                      aulaId,
                      situacao: concluida ? "concluida" : "em_andamento",
                      posicaoSegundos:
                        progresso.tipo === "video"
                          ? progresso.posicaoSegundos
                          : 0,
                      trechos,
                      iniciadaEm: new Date(data),
                      atualizadaEm: new Date(data),
                      concluidaEm:
                        aulaConcluidaEm === null
                          ? null
                          : new Date(aulaConcluidaEm),
                    } satisfies typeof aulasPersistidas.$inferInsert)
                  : null,
              };
            },
          );
          const vigentes = aulas.filter((aula) => {
            const marco = marcos.find(
              (item) => item.aulaId === aula.progresso.aulaId,
            );
            return (
              marco === undefined ||
              (conclusaoPlanejada !== null &&
                marco.publicadaEm <= conclusaoPlanejada)
            );
          });
          const concluidaEm =
            conclusaoPlanejada !== null &&
            vigentes.length > 0 &&
            vigentes.every(
              (aula) =>
                aula.concluidaEm !== null &&
                aula.concluidaEm <= conclusaoPlanejada,
            )
              ? conclusaoPlanejada
              : null;
          return {
            empresaId,
            usuarioId: membro.usuarioId,
            jornadaId,
            matricula: {
              id: matriculaId,
              cursoId,
              matriculadoEm,
              concluidaEm,
            },
            linhaMatricula: {
              id: matriculaId,
              empresaId,
              usuarioId: membro.usuarioId,
              cursoId,
              jornadaId,
              criadaEm: new Date(matriculadoEm),
              concluidaEm: concluidaEm === null ? null : new Date(concluidaEm),
            } satisfies typeof matriculas.$inferInsert,
            aulas,
            reflexoes: [] satisfies (typeof reflexoes.$inferInsert)[],
          };
        },
      );
    });

  return montarProgressoIndividual(
    referencia,
    publicacao,
    historicoIndividual,
    marcos,
  ).pipe(
    Effect.map((individual) => [
      ...montarGrupo(lumen),
      ...montarGrupo(ponte),
      ...individual,
    ]),
  );
};

export const montarReflexoesIndividuais = (
  referencia: Date,
  publicacao: Publicacao,
  historia: HistoricoIndividualDemonstracao,
) =>
  Effect.forEach(historia.reflexoes, (reflexao, indice) => {
    const cursoId = cursoIdSchema.parse(`curso-${reflexao.cursoSlug}`);
    const aula = aulasPublicadasDoCurso(publicacao, cursoId)[reflexao.aula];
    if (aula === undefined)
      return Effect.fail(
        new AulaReflexaoAusente({
          cursoSlug: reflexao.cursoSlug,
          aula: reflexao.aula,
        }),
      );
    return Effect.succeed(
      aula.dados.blocos
        .filter((bloco) => bloco.tipo === "reflita")
        .slice(0, 1)
        .map(
          (pergunta) =>
            ({
              id: reflexaoIdSchema.parse(
                `reflexao-demonstracao-${historia.usuarioId}-${indice}`,
              ),
              empresaId: historia.empresaId,
              usuarioId: historia.usuarioId,
              aulaId: aula.aulaId,
              cursoId,
              pergunta: pergunta.pergunta,
              texto: reflexao.texto,
              enviadaEm: new Date(
                referencia.getTime() - reflexao.diasAtras * 86_400_000,
              ),
            }) satisfies typeof reflexoes.$inferInsert,
        ),
    );
  }).pipe(Effect.map((itens) => itens.flat()));

export const montarProgressoIndividual = (
  referencia: Date,
  publicacao: Publicacao,
  historia: HistoricoIndividualDemonstracao,
  marcos: ReturnType<typeof montarMarcosPublicacaoDemonstracao>,
) =>
  Effect.gen(function* () {
    const instante = (dias: number) =>
      new Date(referencia.getTime() - dias * 86_400_000).toISOString();
    const slugs = new Set([
      ...historia.matriculas.map((item) => item.cursoSlug),
      ...historia.atividades.map((item) => item.cursoSlug),
    ]);
    const cursos = yield* Effect.forEach([...slugs], (slug) => {
      const cursoId = cursoIdSchema.parse(`curso-${slug}`);
      const curso = publicacao.cursosPublicados.find(
        (item) => item.id === cursoId,
      );
      return curso === undefined
        ? Effect.fail(new CursoHistoricoAusente({ cursoId }))
        : Effect.succeed({
            slug,
            cursoId,
            jornadaId: curso.jornadaId,
            aulas: aulasPublicadasDoCurso(publicacao, cursoId),
          });
    });
    const fatos = projetarFatosProgressoIndividual(
      referencia,
      historia,
      cursos.map(({ cursoId, jornadaId, aulas }) => ({
        cursoId,
        jornadaId,
        aulas: aulas.map(({ aulaId, dados }) => ({ aulaId, tipo: dados.tipo })),
      })),
      marcos,
    );
    const reflexoesIndividuais = yield* montarReflexoesIndividuais(
      referencia,
      publicacao,
      historia,
    );
    return cursos.flatMap(({ slug, cursoId, jornadaId, aulas: aulasCurso }) =>
      fatos
        .filter((fato) => fato.cursoId === cursoId)
        .map((fato) => {
          const matriculaId = matriculaIdSchema.parse(
            `matricula-${historia.empresaId}-${historia.usuarioId}-${slug}`,
          );
          const matriculadoEm = fato.matriculadoEm;
          const aulas = fato.aulas.flatMap((fatoAula, indice) =>
            aulasCurso
              .filter(({ aulaId }) => aulaId === fatoAula.aulaId)
              .map(({ aulaId, dados }) => {
                const atividades = historia.atividades
                  .filter(
                    (item) => item.cursoSlug === slug && item.aula === indice,
                  )
                  .toSorted((a, b) => b.diasAtras - a.diasAtras);
                const ultima = atividades.at(-1);
                const iniciadaEm = fatoAula.iniciadaEm;
                const atualizadaEm =
                  ultima === undefined || dados.tipo === "ao_vivo"
                    ? null
                    : instante(ultima.diasAtras);
                const duracao =
                  dados.tipo === "video"
                    ? dados.blocos
                        .filter((bloco) => bloco.tipo === "video")
                        .reduce(
                          (total, bloco) => total + bloco.duracaoSegundos,
                          0,
                        )
                    : 0;
                const fracoes = atividades.map((atividade) =>
                  atividade.fracaoVideo === null ? 1 : atividade.fracaoVideo,
                );
                const fracao = fracoes.length === 0 ? 0 : Math.max(...fracoes);
                const concluidaEm = fatoAula.concluidaEm;
                const concluida = concluidaEm !== null;
                const situacao = concluida
                  ? "concluida"
                  : iniciadaEm === null
                    ? "nao_iniciada"
                    : "em_andamento";
                const posicaoSegundos =
                  ultima === undefined || ultima.fracaoVideo === null
                    ? ultima === undefined
                      ? 0
                      : duracao
                    : duracao * ultima.fracaoVideo;
                const trechos: readonly TrechoAssistido[] =
                  fracao === 0 || dados.tipo !== "video"
                    ? []
                    : [{ inicioSegundos: 0, fimSegundos: duracao * fracao }];
                const progresso: ProgressoAula =
                  dados.tipo === "video"
                    ? {
                        tipo: "video",
                        aulaId,
                        situacao,
                        posicaoSegundos,
                        fracaoAssistida: fracao,
                        fracaoParaConcluir: 0.8,
                      }
                    : { tipo: dados.tipo, aulaId, situacao };
                return {
                  progresso,
                  iniciadaEm,
                  concluidaEm,
                  trechos,
                  linha:
                    iniciadaEm === null || atualizadaEm === null
                      ? null
                      : ({
                          empresaId: historia.empresaId,
                          usuarioId: historia.usuarioId,
                          matriculaId,
                          cursoId,
                          aulaId,
                          situacao: concluida ? "concluida" : "em_andamento",
                          posicaoSegundos,
                          trechos,
                          iniciadaEm: new Date(iniciadaEm),
                          atualizadaEm: new Date(atualizadaEm),
                          concluidaEm:
                            concluidaEm === null ? null : new Date(concluidaEm),
                        } satisfies typeof aulasPersistidas.$inferInsert),
                };
              }),
          );
          const reflexoesCurso = reflexoesIndividuais.filter(
            (reflexao) => reflexao.cursoId === cursoId,
          );
          const concluidaEm = fato.concluidaEm;
          return {
            empresaId: historia.empresaId,
            usuarioId: historia.usuarioId,
            jornadaId,
            matricula: { id: matriculaId, cursoId, matriculadoEm, concluidaEm },
            linhaMatricula: {
              id: matriculaId,
              empresaId: historia.empresaId,
              usuarioId: historia.usuarioId,
              cursoId,
              jornadaId,
              criadaEm: new Date(matriculadoEm),
              concluidaEm: concluidaEm === null ? null : new Date(concluidaEm),
            } satisfies typeof matriculas.$inferInsert,
            aulas,
            reflexoes: reflexoesCurso,
          };
        }),
    );
  });
