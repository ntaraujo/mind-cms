import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  type AgendaDemonstracao,
  type ArquivoMidiaId,
  type EventoAoVivoResumo,
  type PresencaAoVivo,
  type ParticipantesDemonstracao,
  type SessaoAoVivo,
} from "@mind/contrato";

export const selecionarTurmaDemonstracao = (
  participantes: ParticipantesDemonstracao,
) =>
  participantes
    .filter(({ empresaId }) => empresaId === "empresa-lumen")
    .slice(0, 6);

export const montarAgendaMetricas = (
  referencia: Date,
  turmaDemonstracao: ParticipantesDemonstracao,
) => {
  const instante = (dias: number, minutos: number) =>
    new Date(
      referencia.getTime() + dias * 86_400_000 + minutos * 60_000,
    ).toISOString();
  const jornadaId = jornadaIdSchema.parse("jornada-flow");
  const sessaoPassadaId = sessaoIdSchema.parse("sessao-decidir-incompleto");
  const sessaoFuturaId = sessaoIdSchema.parse("sessao-conversas-ao-vivo");
  const sessaoPresencialId = sessaoIdSchema.parse(
    "sessao-oficina-foco-abertura",
  );
  const eventos = [
    {
      id: eventoAoVivoIdSchema.parse("evento-decidir-incompleto"),
      jornadaId,
      titulo: "Live: decidir com informação incompleta",
      inicio: instante(-53, 0),
      duracaoMinutos: 45,
      modalidade: "online",
      local: "Sala online da plataforma",
    },
    {
      id: eventoAoVivoIdSchema.parse("evento-conversas-ao-vivo"),
      jornadaId,
      titulo: "Encontro ao vivo: conversas difíceis na prática",
      inicio: instante(7, 0),
      duracaoMinutos: 60,
      modalidade: "online",
      local: "Sala online da plataforma",
    },
    {
      id: eventoAoVivoIdSchema.parse("evento-oficina-foco"),
      jornadaId,
      titulo: "Oficina presencial: foco no trabalho híbrido",
      inicio: instante(-39, 0),
      duracaoMinutos: 60,
      modalidade: "presencial",
      local: "Sede da Lumen Energia",
    },
  ] satisfies readonly EventoAoVivoResumo[];
  const sessoes = [
    {
      id: sessaoPassadaId,
      eventoId: eventoAoVivoIdSchema.parse("evento-decidir-incompleto"),
      titulo: "Perguntas e respostas com a turma",
      inicio: instante(-53, 0),
      fim: instante(-53, 45),
      jornadaId,
      cursoId: cursoIdSchema.parse("curso-decisao-sob-pressao"),
      aulaId: aulaIdSchema.parse("aula-decisao-sob-pressao-ao-vivo"),
      modalidade: "online",
      sala: null,
    },
    {
      id: sessaoFuturaId,
      eventoId: eventoAoVivoIdSchema.parse("evento-conversas-ao-vivo"),
      titulo: "Roteiro para a conversa que você está adiando",
      inicio: instante(7, 0),
      fim: instante(7, 60),
      jornadaId,
      cursoId: cursoIdSchema.parse("curso-conversas-dificeis"),
      aulaId: aulaIdSchema.parse("aula-conversas-dificeis-ao-vivo"),
      modalidade: "online",
      sala: null,
    },
    {
      id: sessaoPresencialId,
      eventoId: eventoAoVivoIdSchema.parse("evento-oficina-foco"),
      titulo: "O custo das interrupções",
      inicio: instante(-39, 0),
      fim: instante(-39, 60),
      jornadaId,
      cursoId: cursoIdSchema.parse("curso-foco-e-atencao-no-trabalho-hibrido"),
      aulaId: aulaIdSchema.parse(
        "aula-foco-e-atencao-no-trabalho-hibrido-ao-vivo",
      ),
      modalidade: "presencial",
      sala: "Sala Ipê",
    },
  ] satisfies readonly Omit<SessaoAoVivo, "gravacaoId">[];
  const empresaId = empresaIdSchema.parse("empresa-lumen");
  const inscricoes = turmaDemonstracao.flatMap(({ membro }) =>
    eventos.map((evento) => ({
      empresaId,
      usuarioId: membro.usuarioId,
      eventoId: evento.id,
      confirmadoEm:
        evento.id === eventoAoVivoIdSchema.parse("evento-conversas-ao-vivo")
          ? instante(-21, 0)
          : new Date(
              new Date(evento.inicio).getTime() - 86_400_000,
            ).toISOString(),
    })),
  );
  const presencas = turmaDemonstracao.flatMap(({ membro }) => [
    {
      empresaId,
      usuarioId: membro.usuarioId,
      presenca: {
        sessaoId: sessaoPassadaId,
        registradaEm: instante(-53, 2),
        origem: "link",
        duracaoSegundos: 41 * 60,
      } satisfies PresencaAoVivo,
    },
    {
      empresaId,
      usuarioId: membro.usuarioId,
      presenca: {
        sessaoId: sessaoPresencialId,
        registradaEm: instante(-39, 2),
        origem: "qr_sala",
        duracaoSegundos: null,
      } satisfies PresencaAoVivo,
    },
  ]);
  return {
    empresaId,
    eventos,
    sessoes,
    inscricoes,
    presencas,
  } satisfies AgendaDemonstracao;
};

export const montarAgendaLumen = (
  referencia: Date,
  meios: {
    gravacaoId: ArquivoMidiaId;
    linkPassado: string;
    linkFuturo: string;
  },
  turmaDemonstracao: ParticipantesDemonstracao,
) => {
  const agenda = montarAgendaMetricas(referencia, turmaDemonstracao);
  const sessaoPassadaId = sessaoIdSchema.parse("sessao-decidir-incompleto");
  const sessaoFuturaId = sessaoIdSchema.parse("sessao-conversas-ao-vivo");
  return {
    ...agenda,
    sessoes: agenda.sessoes.map((sessao) => ({
      ...sessao,
      gravacaoId: sessao.id === sessaoPassadaId ? meios.gravacaoId : null,
    })),
    links: [
      { sessaoId: sessaoPassadaId, link: meios.linkPassado },
      { sessaoId: sessaoFuturaId, link: meios.linkFuturo },
    ],
  };
};
