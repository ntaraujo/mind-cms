import {
  cursoIdSchema,
  aulaIdSchema,
  jornadaIdSchema,
  type AulaId,
  type AgendaDemonstracao,
  type CursoId,
  type EmpresaId,
  type FatosProgressoDemonstracao,
  type HistoricoIndividualDemonstracao,
  type JornadaId,
  type ParticipantesDemonstracao,
  type UsuarioId,
} from "@mind/contrato";

const cursosLumen = [
  "decisao-sob-pressao",
  "foco-e-atencao-no-trabalho-hibrido",
  "conversas-dificeis",
];
const cursosPonte = ["seguranca-psicologica-na-pratica"];

export const planejarCursosDemonstracao = (
  empresaId: string,
  concluiuJornada: boolean,
  referencia: Date,
) => {
  const cursos =
    empresaId === "empresa-lumen"
      ? cursosLumen
      : empresaId === "empresa-ponte"
        ? cursosPonte
        : [];
  const jornada = empresaId === "empresa-lumen" ? "flow" : "mastery";
  return (concluiuJornada ? cursos : cursos.slice(0, 1)).map(
    (slug, indiceCurso) => ({
      slug,
      indiceCurso,
      cursoId: cursoIdSchema.parse(`curso-${slug}`),
      jornadaId: jornadaIdSchema.parse(`jornada-${jornada}`),
      matriculadoEm: instanteProgresso(referencia, -60 + indiceCurso * 14),
      concluidaEm: concluiuJornada
        ? instanteProgresso(referencia, -52 + indiceCurso * 14)
        : null,
    }),
  );
};

const instanteProgresso = (referencia: Date, dias: number) =>
  new Date(referencia.getTime() + dias * 86_400_000).toISOString();

export const montarMarcosPublicacaoDemonstracao = (
  referencia: Date,
  agenda: AgendaDemonstracao,
) =>
  agenda.sessoes.flatMap((sessao) =>
    sessao.id === "sessao-decidir-incompleto"
      ? [
          {
            aulaId: aulaIdSchema.parse(`${sessao.aulaId}-gravacao`),
            publicadaEm: instanteProgresso(referencia, -23),
          },
        ]
      : sessao.id === "sessao-conversas-ao-vivo"
        ? [
            {
              aulaId: sessao.aulaId,
              publicadaEm: instanteProgresso(referencia, -22),
            },
          ]
        : [],
  );

export const projetarFatosProgressoIndividual = (
  referencia: Date,
  historia: HistoricoIndividualDemonstracao,
  cursos: readonly {
    cursoId: CursoId;
    jornadaId: JornadaId;
    aulas: readonly {
      aulaId: AulaId;
      tipo: "video" | "texto" | "ao_vivo";
    }[];
  }[],
  marcos: ReturnType<typeof montarMarcosPublicacaoDemonstracao>,
) => {
  const slugs = new Set([
    ...historia.matriculas.map((item) => item.cursoSlug),
    ...historia.atividades.map((item) => item.cursoSlug),
  ]);
  return [...slugs].flatMap((slug) => {
    const cursoId = cursoIdSchema.parse(`curso-${slug}`);
    return cursos
      .filter((item) => item.cursoId === cursoId)
      .map((curso) => {
        const datasMatricula = [
          ...historia.matriculas.filter((item) => item.cursoSlug === slug),
          ...historia.atividades.filter((item) => item.cursoSlug === slug),
        ].map((item) => item.diasAtras);
        const matriculadoEm = instanteProgresso(
          referencia,
          -Math.max(...datasMatricula),
        );
        const aulas = curso.aulas.map((aula, indice) => {
          const atividades = historia.atividades
            .filter((item) => item.cursoSlug === slug && item.aula === indice)
            .toSorted((a, b) => b.diasAtras - a.diasAtras);
          const primeira = atividades[0];
          const conclusao =
            aula.tipo === "ao_vivo"
              ? undefined
              : atividades.find(
                  (atividade) =>
                    aula.tipo === "texto" ||
                    atividade.fracaoVideo === null ||
                    atividade.fracaoVideo >= 0.8,
                );
          return {
            aulaId: aula.aulaId,
            ordemAula: indice + 1,
            iniciadaEm:
              primeira === undefined || aula.tipo === "ao_vivo"
                ? null
                : instanteProgresso(referencia, -primeira.diasAtras),
            concluidaEm:
              conclusao === undefined
                ? null
                : instanteProgresso(referencia, -conclusao.diasAtras),
          };
        });
        const instantes = aulas
          .flatMap((aula) =>
            aula.concluidaEm === null ? [] : [aula.concluidaEm],
          )
          .sort();
        const concluidaEm = instantes.find((instante) => {
          const vigentes = aulas.filter((aula) => {
            const marco = marcos.find((item) => item.aulaId === aula.aulaId);
            return marco === undefined || marco.publicadaEm <= instante;
          });
          return (
            vigentes.length > 0 &&
            vigentes.every(
              (aula) =>
                aula.concluidaEm !== null && aula.concluidaEm <= instante,
            )
          );
        });
        return {
          empresaId: historia.empresaId,
          alunoId: historia.usuarioId,
          cursoId,
          jornadaId: curso.jornadaId,
          matriculadoEm,
          concluidaEm: concluidaEm === undefined ? null : concluidaEm,
          aulas,
        };
      });
  }) satisfies FatosProgressoDemonstracao;
};

export const planejarAulaDemonstracao = (
  referencia: Date,
  indiceCurso: number,
  indiceAula: number,
  concluiuJornada: boolean,
  aoVivo: boolean,
  presencaEm: string | null,
  publicadaEm: string | null,
) => {
  const concluida = aoVivo
    ? presencaEm !== null
    : publicadaEm === null && (concluiuJornada || indiceAula < 3);
  const iniciada = aoVivo
    ? presencaEm !== null
    : publicadaEm === null && (concluiuJornada || indiceAula <= 3);
  const data =
    presencaEm === null
      ? instanteProgresso(referencia, -59 + indiceCurso * 14 + indiceAula / 2)
      : presencaEm;
  return {
    concluida,
    iniciada,
    data,
    iniciadaEm: iniciada ? data : null,
    concluidaEm: concluida ? data : null,
  };
};

export const projetarFatosProgressoDemonstracao = (
  grupos: readonly {
    id: EmpresaId;
    membros: readonly { id: UsuarioId }[];
  }[],
  aulasPublicadas: readonly {
    cursoId: CursoId;
    aulaId: AulaId;
    tipo: "video" | "texto" | "ao_vivo";
  }[],
  referencia: Date,
  turma: ParticipantesDemonstracao,
  presencas: readonly {
    empresaId: EmpresaId;
    usuarioId: UsuarioId;
    aulaId: AulaId;
    registradaEm: string;
  }[],
  marcos: ReturnType<typeof montarMarcosPublicacaoDemonstracao>,
) => {
  const concluintes = new Set(turma.map(({ membro }) => membro.usuarioId));
  return grupos.flatMap((empresa) =>
    empresa.membros.flatMap(({ id: alunoId }) => {
      const concluiuJornada = concluintes.has(alunoId);
      return planejarCursosDemonstracao(
        empresa.id,
        concluiuJornada,
        referencia,
      ).map((plano) => {
        const aulas = aulasPublicadas
          .filter((aula) => aula.cursoId === plano.cursoId)
          .map((aula, indiceAula) => {
            const presenca = presencas.find(
              (item) =>
                item.empresaId === empresa.id &&
                item.usuarioId === alunoId &&
                item.aulaId === aula.aulaId,
            );
            const marco = marcos.find((item) => item.aulaId === aula.aulaId);
            const fato = planejarAulaDemonstracao(
              referencia,
              plano.indiceCurso,
              indiceAula,
              concluiuJornada,
              aula.tipo === "ao_vivo",
              presenca === undefined ? null : presenca.registradaEm,
              marco === undefined ? null : marco.publicadaEm,
            );
            return {
              aulaId: aula.aulaId,
              ordemAula: indiceAula + 1,
              iniciadaEm: fato.iniciadaEm,
              concluidaEm: fato.concluidaEm,
            };
          });
        const instanteConclusao = plano.concluidaEm;
        const vigentes = aulas.filter((aula) => {
          const marco = marcos.find((item) => item.aulaId === aula.aulaId);
          return (
            marco === undefined ||
            (instanteConclusao !== null &&
              marco.publicadaEm <= instanteConclusao)
          );
        });
        const concluidaEm =
          instanteConclusao !== null &&
          vigentes.length > 0 &&
          vigentes.every(
            (aula) =>
              aula.concluidaEm !== null &&
              aula.concluidaEm <= instanteConclusao,
          )
            ? instanteConclusao
            : null;
        return {
          empresaId: empresa.id,
          alunoId,
          cursoId: plano.cursoId,
          jornadaId: plano.jornadaId,
          matriculadoEm: plano.matriculadoEm,
          concluidaEm,
          aulas,
        };
      });
    }),
  ) satisfies FatosProgressoDemonstracao;
};
