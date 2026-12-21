import {
  matriculaIdSchema,
  cursoIdSchema,
  reflexaoIdSchema,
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

import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";
import type { montarAgendaLumen } from "./agenda";

export const montarProgressoDemonstracao = (
  referencia: Date,
  publicacao: ReturnType<typeof mapearAcervoParaPublicacao>,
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
          const modulos = publicacao.modulosPublicados
            .filter((modulo) => modulo.cursoId === cursoId)
            .sort((a, b) => a.posicao - b.posicao);
          const topologia = modulos.flatMap((modulo) =>
            publicacao.aulasTopologiaPublicada
              .filter((aula) => aula.moduloId === modulo.id)
              .sort((a, b) => a.posicao - b.posicao),
          );
          const aulas = topologia.map(({ aulaId }, indiceAula) => {
            const publicada = publicacao.aulasPublicadas.find(
              (aula) => aula.aulaId === aulaId,
            );
            if (publicada === undefined) {
              throw new Error(`Aula publicada ausente: ${aulaId}`);
            }
            const versao = publicacao.versoesAula.find(
              (item) => item.id === publicada.versaoId,
            );
            if (versao === undefined) {
              throw new Error(
                `Versão publicada ausente: ${publicada.versaoId}`,
              );
            }
            const dados = versao.dados;
            const sessao = agenda.sessoes.find(
              (item) => item.aulaId === aulaId,
            );
            if (dados.tipo === "ao_vivo" && sessao === undefined) {
              throw new Error(`Sessão da aula ao vivo ausente: ${aulaId}`);
            }
            const presenca = agenda.presencas.find(
              (item) =>
                item.empresaId === empresaId &&
                item.usuarioId === membro.usuarioId &&
                sessao !== undefined &&
                item.presenca.sessaoId === sessao.id,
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
            const progresso: ProgressoAula = (() => {
              if (dados.tipo === "video") {
                const videos = dados.blocos.filter(
                  (bloco) => bloco.tipo === "video",
                );
                if (videos.length === 0) {
                  throw new Error(
                    `Vídeo publicado sem bloco de vídeo: ${aulaId}`,
                  );
                }
                return {
                  tipo: "video",
                  aulaId,
                  situacao,
                  posicaoSegundos: concluida
                    ? videos.reduce(
                        (total, video) => total + video.duracaoSegundos,
                        0,
                      )
                    : 0,
                  fracaoAssistida: concluida ? 1 : 0,
                  fracaoParaConcluir: 0.8,
                };
              }
              return { tipo: dados.tipo, aulaId, situacao };
            })();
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
          });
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

  return [
    ...montarGrupo(lumen),
    ...montarGrupo(ponte),
    ...montarProgressoIndividual(
      referencia,
      publicacao,
      historicoIndividual,
      marcos,
    ),
  ];
};

export const montarReflexoesIndividuais = (
  referencia: Date,
  publicacao: ReturnType<typeof mapearAcervoParaPublicacao>,
  historia: HistoricoIndividualDemonstracao,
) =>
  historia.reflexoes.map((reflexao, indice) => {
    const cursoId = cursoIdSchema.parse(`curso-${reflexao.cursoSlug}`);
    const modulos = publicacao.modulosPublicados
      .filter((modulo) => modulo.cursoId === cursoId)
      .sort((a, b) => a.posicao - b.posicao);
    const topologia = modulos.flatMap((modulo) =>
      publicacao.aulasTopologiaPublicada
        .filter((aula) => aula.moduloId === modulo.id)
        .sort((a, b) => a.posicao - b.posicao),
    );
    const topologiaAula = topologia[reflexao.aula];
    if (topologiaAula === undefined)
      throw new Error(
        `Aula de reflexão ausente: ${reflexao.cursoSlug}#${reflexao.aula}`,
      );
    const publicada = publicacao.aulasPublicadas.find(
      (item) => item.aulaId === topologiaAula.aulaId,
    );
    if (publicada === undefined)
      throw new Error(`Aula publicada ausente: ${topologiaAula.aulaId}`);
    const versao = publicacao.versoesAula.find(
      (item) => item.id === publicada.versaoId,
    );
    if (versao === undefined)
      throw new Error(`Versão publicada ausente: ${publicada.versaoId}`);
    const pergunta = versao.dados.blocos.find(
      (bloco) => bloco.tipo === "reflita",
    );
    if (pergunta === undefined)
      throw new Error(`Pergunta de reflexão ausente: ${topologiaAula.aulaId}`);
    return {
      id: reflexaoIdSchema.parse(
        `reflexao-demonstracao-${historia.usuarioId}-${indice}`,
      ),
      empresaId: historia.empresaId,
      usuarioId: historia.usuarioId,
      aulaId: topologiaAula.aulaId,
      cursoId,
      pergunta: pergunta.pergunta,
      texto: reflexao.texto,
      enviadaEm: new Date(
        referencia.getTime() - reflexao.diasAtras * 86_400_000,
      ),
    } satisfies typeof reflexoes.$inferInsert;
  });

export const montarProgressoIndividual = (
  referencia: Date,
  publicacao: ReturnType<typeof mapearAcervoParaPublicacao>,
  historia: HistoricoIndividualDemonstracao,
  marcos: ReturnType<typeof montarMarcosPublicacaoDemonstracao>,
) => {
  const instante = (dias: number) =>
    new Date(referencia.getTime() - dias * 86_400_000).toISOString();
  const slugs = new Set([
    ...historia.matriculas.map((item) => item.cursoSlug),
    ...historia.atividades.map((item) => item.cursoSlug),
  ]);
  const fatos = projetarFatosProgressoIndividual(
    referencia,
    historia,
    [...slugs].map((slug) => {
      const cursoId = cursoIdSchema.parse(`curso-${slug}`);
      const curso = publicacao.cursosPublicados.find(
        (item) => item.id === cursoId,
      );
      if (curso === undefined)
        throw new Error(`Curso publicado ausente: ${cursoId}`);
      const modulos = publicacao.modulosPublicados
        .filter((modulo) => modulo.cursoId === cursoId)
        .sort((a, b) => a.posicao - b.posicao);
      const aulas = modulos.flatMap((modulo) =>
        publicacao.aulasTopologiaPublicada
          .filter((aula) => aula.moduloId === modulo.id)
          .sort((a, b) => a.posicao - b.posicao)
          .map(({ aulaId }) => {
            const publicada = publicacao.aulasPublicadas.find(
              (item) => item.aulaId === aulaId,
            );
            if (publicada === undefined)
              throw new Error(`Aula publicada ausente: ${aulaId}`);
            const versao = publicacao.versoesAula.find(
              (item) => item.id === publicada.versaoId,
            );
            if (versao === undefined)
              throw new Error(
                `Versão publicada ausente: ${publicada.versaoId}`,
              );
            return { aulaId, tipo: versao.dados.tipo };
          }),
      );
      return { cursoId, jornadaId: curso.jornadaId, aulas };
    }),
    marcos,
  );
  const reflexoesIndividuais = montarReflexoesIndividuais(
    referencia,
    publicacao,
    historia,
  );
  return [...slugs].map((slug) => {
    const cursoId = cursoIdSchema.parse(`curso-${slug}`);
    const curso = publicacao.cursosPublicados.find(
      (item) => item.id === cursoId,
    );
    if (curso === undefined)
      throw new Error(`Curso publicado ausente: ${cursoId}`);
    const matriculaId = matriculaIdSchema.parse(
      `matricula-${historia.empresaId}-${historia.usuarioId}-${slug}`,
    );
    const fato = fatos.find((item) => item.cursoId === cursoId);
    if (fato === undefined)
      throw new Error(`Fato de progresso ausente: ${cursoId}`);
    const matriculadoEm = fato.matriculadoEm;
    const modulos = publicacao.modulosPublicados
      .filter((modulo) => modulo.cursoId === cursoId)
      .sort((a, b) => a.posicao - b.posicao);
    const topologia = modulos.flatMap((modulo) =>
      publicacao.aulasTopologiaPublicada
        .filter((aula) => aula.moduloId === modulo.id)
        .sort((a, b) => a.posicao - b.posicao),
    );
    const aulas = topologia.map(({ aulaId }, indice) => {
      const publicada = publicacao.aulasPublicadas.find(
        (item) => item.aulaId === aulaId,
      );
      if (publicada === undefined)
        throw new Error(`Aula publicada ausente: ${aulaId}`);
      const versao = publicacao.versoesAula.find(
        (item) => item.id === publicada.versaoId,
      );
      if (versao === undefined)
        throw new Error(`Versão publicada ausente: ${publicada.versaoId}`);
      const dados = versao.dados;
      const atividades = historia.atividades
        .filter((item) => item.cursoSlug === slug && item.aula === indice)
        .toSorted((a, b) => b.diasAtras - a.diasAtras);
      const ultima = atividades.at(-1);
      const fatoAula = fato.aulas[indice];
      if (fatoAula === undefined)
        throw new Error(`Fato de aula ausente: ${aulaId}`);
      const iniciadaEm = fatoAula.iniciadaEm;
      const atualizadaEm =
        ultima === undefined || dados.tipo === "ao_vivo"
          ? null
          : instante(ultima.diasAtras);
      const duracao =
        dados.tipo === "video"
          ? dados.blocos
              .filter((bloco) => bloco.tipo === "video")
              .reduce((total, bloco) => total + bloco.duracaoSegundos, 0)
          : 0;
      if (dados.tipo === "video" && duracao === 0)
        throw new Error(`Vídeo publicado sem duração: ${aulaId}`);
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
    });
    const reflexoesCurso = reflexoesIndividuais.filter(
      (reflexao) => reflexao.cursoId === cursoId,
    );
    const concluidaEm = fato.concluidaEm;
    return {
      empresaId: historia.empresaId,
      usuarioId: historia.usuarioId,
      jornadaId: curso.jornadaId,
      matricula: { id: matriculaId, cursoId, matriculadoEm, concluidaEm },
      linhaMatricula: {
        id: matriculaId,
        empresaId: historia.empresaId,
        usuarioId: historia.usuarioId,
        cursoId,
        jornadaId: curso.jornadaId,
        criadaEm: new Date(matriculadoEm),
        concluidaEm: concluidaEm === null ? null : new Date(concluidaEm),
      } satisfies typeof matriculas.$inferInsert,
      aulas,
      reflexoes: reflexoesCurso,
    };
  });
};
