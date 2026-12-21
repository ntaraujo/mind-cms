import {
  arquivoMidiaIdSchema,
  aulaIdSchema,
  codigoQrSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  type AgendaDemonstracao,
  type EmpresaId,
  type EventoAoVivoResumo,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type SessaoAoVivo,
  type UsuarioId,
} from "@mind/contrato";

import { eventosDemonstracao } from "./dados/eventos-demonstracao";

const MINUTO_MS = 60_000;
const DIA_MS = 24 * 60 * MINUTO_MS;

export interface SessaoMock {
  readonly empresaId: EmpresaId;
  sessao: SessaoAoVivo;
  readonly link: string | null;
}

export interface EventoMock {
  readonly empresaId: EmpresaId;
  readonly resumo: EventoAoVivoResumo;
}

export interface IngressoMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  ingresso: IngressoAoVivo;
}

export interface PresencaMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  presenca: PresencaAoVivo;
}

const ponte = empresaIdSchema.parse("empresa-ponte");
const lumen = empresaIdSchema.parse("empresa-lumen");

const proximaOcorrencia = (agora: Date, diaDaSemana: number, hora: number) => {
  const data = new Date(agora);
  data.setUTCHours(hora, 0, 0, 0);
  data.setUTCDate(
    data.getUTCDate() + ((diaDaSemana - data.getUTCDay() + 7) % 7),
  );
  if (data.getTime() <= agora.getTime()) data.setUTCDate(data.getUTCDate() + 7);
  return data;
};

const somar = (data: Date, ms: number) => new Date(data.getTime() + ms);

/** Arredonda para a meia hora cheia anterior: agenda real não marca 14:49. */
const meiaHoraAntes = (data: Date) =>
  new Date(Math.floor(data.getTime() / (30 * MINUTO_MS)) * 30 * MINUTO_MS);

export const historiaEventosAoVivo = (
  agora: Date,
  agenda: AgendaDemonstracao,
) => {
  type Dados = {
    empresaId: EmpresaId;
    id: string;
    titulo: string;
    jornada: string;
    inicio: Date;
    duracaoMinutos: number;
    local: string;
    sessoes: {
      id: string;
      titulo: string;
      curso: string;
      aula: string;
      inicio: Date;
      minutos: number;
      modalidade: SessaoAoVivo["modalidade"];
      sala: string | null;
      link: string | null;
      /** Gravação já anexada na história; `null` deixa a sessão para anexar. */
      gravacao: string | null;
    }[];
  };
  const passada = new Date(agora.getTime() - 9 * DIA_MS);
  passada.setUTCHours(21, 30, 0, 0);
  const terca = proximaOcorrencia(agora, 2, 9);
  // Em andamento: começou entre 10 e 39 minutos atrás, em horário redondo.
  const hibrido = meiaHoraAntes(somar(agora, -10 * MINUTO_MS));
  /** Um dia relativo ao momento em que o mock sobe, num horário redondo (UTC). */
  const diaAs = (dias: number, hora: number, minuto: number) => {
    const data = somar(agora, dias * DIA_MS);
    data.setUTCHours(hora, minuto, 0, 0);
    return data;
  };
  const minutos = (data: Date, quantidade: number) =>
    somar(data, quantidade * MINUTO_MS);
  // A agenda que a equipe da plataforma vê em cada empresa: algo
  // acontecendo agora, vários encontros pela frente (um deles com várias
  // sessões) e encerrados com e sem gravação.
  const lumenPausa = hibrido;
  const lumenOficina = diaAs(2, 13, 0);
  const lumenLiveRitmo = diaAs(12, 22, 0);
  const lumenSummit = diaAs(20, 12, 0);
  const lumenConversas = diaAs(-16, 22, 0);
  const ponteAccountability = diaAs(5, 17, 0);
  const ponteFeedback = diaAs(9, 13, 0);
  const ponteEncontro = diaAs(15, 12, 0);
  const ponteAtendimento = diaAs(-23, 21, 0);

  const dados: Dados[] = [
    {
      empresaId: ponte,
      ...eventosDemonstracao.ponte.passada,
      titulo: "Live: feedback e aprendizagem em equipe",
      inicio: passada,
      duracaoMinutos: 45,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-feedback-em-equipe",
          titulo: "Feedback e aprendizagem em equipe",
          curso: "feedback-erro-e-aprendizagem",
          aula: "feedback-erro-e-aprendizagem-01",
          inicio: passada,
          minutos: 45,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-feedback",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: eventosDemonstracao.ponte.presencial.id,
      titulo: "Sessão presencial: segurança psicológica no time",
      jornada: eventosDemonstracao.ponte.presencial.jornada,
      inicio: terca,
      duracaoMinutos: 120,
      local: "Sede da Ponte Seguros, São Paulo",
      sessoes: [
        {
          id: "sessao-seguranca-presencial",
          titulo: "Como o time fala cedo",
          curso: "seguranca-psicologica-na-pratica",
          aula: "seguranca-psicologica-na-pratica-01",
          inicio: terca,
          minutos: 120,
          modalidade: "presencial",
          sala: "Auditório do 3º andar",
          link: null,
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: eventosDemonstracao.ponte.online.id,
      titulo: "Riscos psicossociais: conversa aberta com a liderança",
      jornada: eventosDemonstracao.ponte.online.jornada,
      inicio: hibrido,
      duracaoMinutos: 60,
      local: "Sede da Ponte Seguros e sala online",
      sessoes: [
        {
          id: "sessao-riscos-conversa-aberta",
          titulo: "O que a liderança faz com o que ouve",
          curso: "riscos-psicossociais-no-trabalho",
          aula: "riscos-psicossociais-no-trabalho-01",
          inicio: hibrido,
          minutos: 60,
          modalidade: "hibrido",
          sala: "Sala Aroeira, 2º andar",
          link: "https://example.com/#sala-demo-riscos",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-lumen-pausas-ao-vivo",
      titulo: "Encontro híbrido: pausas que sustentam o ritmo",
      jornada: "focus",
      inicio: lumenPausa,
      duracaoMinutos: 120,
      local: "Sede da Lumen Energia e sala online",
      sessoes: [
        {
          id: "sessao-lumen-pausa-nao-e-luxo",
          titulo: "Por que a pausa não é luxo",
          curso: "produtividade-sustentavel-e-burnout",
          aula: "produtividade-sustentavel-e-burnout-03",
          inicio: lumenPausa,
          minutos: 60,
          modalidade: "hibrido",
          sala: "Auditório Ipê, térreo",
          link: "https://example.com/#sala-demo-pausas",
          gravacao: null,
        },
        {
          id: "sessao-lumen-plano-de-ritmo",
          titulo: "Plano de ritmo para a próxima semana",
          curso: "produtividade-sustentavel-e-burnout",
          aula: "produtividade-sustentavel-e-burnout-04",
          inicio: minutos(lumenPausa, 60),
          minutos: 60,
          modalidade: "hibrido",
          sala: "Auditório Ipê, térreo",
          link: "https://example.com/#sala-demo-pausas",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-lumen-oficina-decisao",
      titulo: "Oficina presencial: decidir sob pressão",
      jornada: "flow",
      inicio: lumenOficina,
      duracaoMinutos: 180,
      local: "Sede da Lumen Energia",
      sessoes: [
        {
          id: "sessao-lumen-primeiros-minutos",
          titulo: "O que fazer nos primeiros dez minutos",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-02",
          inicio: lumenOficina,
          minutos: 60,
          modalidade: "presencial",
          sala: "Sala Ipê",
          link: null,
          gravacao: null,
        },
        {
          id: "sessao-lumen-decisao-em-grupo",
          titulo: "Exercício em grupo: a decisão que ninguém quer tomar",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-05",
          inicio: minutos(lumenOficina, 75),
          minutos: 75,
          modalidade: "presencial",
          sala: "Sala Ipê",
          link: null,
          gravacao: null,
        },
        {
          id: "sessao-lumen-combinado-do-time",
          titulo: "Fechamento: o combinado do time",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-08",
          inicio: minutos(lumenOficina, 150),
          minutos: 30,
          modalidade: "presencial",
          sala: "Sala Ipê",
          link: null,
          gravacao: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-lumen-ritmo-fim-de-ano",
      titulo: "Live: ritmo sustentável no fim do ano",
      jornada: "focus",
      inicio: lumenLiveRitmo,
      duracaoMinutos: 60,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-lumen-carga-e-pausa",
          titulo: "Perguntas e respostas sobre carga e pausa",
          curso: "produtividade-sustentavel-e-burnout",
          aula: "produtividade-sustentavel-e-burnout-06",
          inicio: lumenLiveRitmo,
          minutos: 60,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-ritmo",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-lumen-summit-lideranca",
      titulo: "Summit Lumen: liderar sob pressão",
      jornada: "flow",
      inicio: lumenSummit,
      duracaoMinutos: 420,
      local: "Centro de Convenções da Lumen e sala online",
      sessoes: [
        {
          id: "sessao-summit-abertura",
          titulo: "Abertura: o custo de decidir no escuro",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-01",
          inicio: lumenSummit,
          minutos: 60,
          modalidade: "hibrido",
          sala: "Auditório principal",
          link: "https://example.com/#sala-demo-summit",
          gravacao: null,
        },
        {
          id: "sessao-summit-conversas",
          titulo: "Conversas difíceis sem roteiro decorado",
          curso: "conversas-dificeis",
          aula: "conversas-dificeis-03",
          inicio: minutos(lumenSummit, 90),
          minutos: 90,
          modalidade: "presencial",
          sala: "Sala Aroeira",
          link: null,
          gravacao: null,
        },
        {
          id: "sessao-summit-foco-distribuido",
          titulo: "Foco em equipe distribuída",
          curso: "foco-e-atencao-no-trabalho-hibrido",
          aula: "foco-e-atencao-no-trabalho-hibrido-04",
          inicio: minutos(lumenSummit, 240),
          minutos: 90,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-summit-foco",
          gravacao: null,
        },
        {
          id: "sessao-summit-encerramento",
          titulo: "Encerramento e próximos passos",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-08",
          inicio: minutos(lumenSummit, 360),
          minutos: 60,
          modalidade: "hibrido",
          sala: "Auditório principal",
          link: "https://example.com/#sala-demo-summit",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-lumen-conversas-lideranca",
      titulo: "Live: conversas difíceis com a liderança",
      jornada: "flow",
      inicio: lumenConversas,
      duracaoMinutos: 90,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-lumen-roteiro-quatro-frases",
          titulo: "O roteiro em quatro frases",
          curso: "conversas-dificeis",
          aula: "conversas-dificeis-02",
          inicio: lumenConversas,
          minutos: 45,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-lideranca",
          gravacao: "video-conversas-dificeis",
        },
        {
          id: "sessao-lumen-perguntas-da-turma",
          titulo: "Perguntas da turma",
          curso: "conversas-dificeis",
          aula: "conversas-dificeis-05",
          inicio: minutos(lumenConversas, 45),
          minutos: 45,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-lideranca",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: "evento-ponte-accountability",
      titulo: "Live: accountability sem medo",
      jornada: "mastery",
      inicio: ponteAccountability,
      duracaoMinutos: 60,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-ponte-accountability",
          titulo: "Combinados que o time consegue cumprir",
          curso: "accountability-sem-medo",
          aula: "accountability-sem-medo-02",
          inicio: ponteAccountability,
          minutos: 60,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-accountability",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: "evento-ponte-feedback-cedo",
      titulo: "Oficina presencial: feedback que chega cedo",
      jornada: "mastery",
      inicio: ponteFeedback,
      duracaoMinutos: 150,
      local: "Sede da Ponte Seguros, São Paulo",
      sessoes: [
        {
          id: "sessao-ponte-feedback-dez-minutos",
          titulo: "Feedback em uma conversa de dez minutos",
          curso: "feedback-erro-e-aprendizagem",
          aula: "feedback-erro-e-aprendizagem-03",
          inicio: ponteFeedback,
          minutos: 60,
          modalidade: "presencial",
          sala: "Sala Jatobá, 5º andar",
          link: null,
          gravacao: null,
        },
        {
          id: "sessao-ponte-pratica-em-trios",
          titulo: "Prática em trios",
          curso: "feedback-erro-e-aprendizagem",
          aula: "feedback-erro-e-aprendizagem-04",
          inicio: minutos(ponteFeedback, 90),
          minutos: 60,
          modalidade: "presencial",
          sala: "Sala Jatobá, 5º andar",
          link: null,
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: "evento-ponte-cuidado-do-time",
      titulo: "Encontro Ponte: riscos psicossociais e cuidado do time",
      jornada: "focus",
      inicio: ponteEncontro,
      duracaoMinutos: 300,
      local: "Sede da Ponte Seguros e sala online",
      sessoes: [
        {
          id: "sessao-ponte-mapa-de-riscos",
          titulo: "O mapa de riscos da sua área",
          curso: "riscos-psicossociais-no-trabalho",
          aula: "riscos-psicossociais-no-trabalho-02",
          inicio: ponteEncontro,
          minutos: 60,
          modalidade: "hibrido",
          sala: "Auditório do 3º andar",
          link: "https://example.com/#sala-demo-cuidado",
          gravacao: null,
        },
        {
          id: "sessao-ponte-sinais-de-sobrecarga",
          titulo: "Sinais de sobrecarga que o time mostra cedo",
          curso: "riscos-psicossociais-no-trabalho",
          aula: "riscos-psicossociais-no-trabalho-04",
          inicio: minutos(ponteEncontro, 90),
          minutos: 90,
          modalidade: "presencial",
          sala: "Sala Aroeira, 2º andar",
          link: null,
          gravacao: null,
        },
        {
          id: "sessao-ponte-plano-de-cuidado",
          titulo: "Plano de cuidado para o próximo trimestre",
          curso: "riscos-psicossociais-no-trabalho",
          aula: "riscos-psicossociais-no-trabalho-05",
          inicio: minutos(ponteEncontro, 210),
          minutos: 90,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-cuidado",
          gravacao: null,
        },
      ],
    },
    {
      empresaId: ponte,
      id: "evento-ponte-atendimento",
      titulo: "Live: segurança psicológica no atendimento",
      jornada: "mastery",
      inicio: ponteAtendimento,
      duracaoMinutos: 60,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-ponte-atendimento",
          titulo: "Errar na frente do cliente",
          curso: "seguranca-psicologica-na-pratica",
          aula: "seguranca-psicologica-na-pratica-02",
          inicio: ponteAtendimento,
          minutos: 60,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-atendimento",
          gravacao: "video-foco-e-atencao-trabalho-hibrido",
        },
      ],
    },
  ];

  const eventos: EventoMock[] = [
    ...agenda.eventos.map((resumo) => ({
      empresaId: agenda.empresaId,
      resumo,
    })),
    ...dados.map((item) => {
      const [primeira] = item.sessoes;
      if (primeira === undefined) {
        throw new Error(`Evento ${item.id} sem sessão na história do mock`);
      }
      return {
        empresaId: item.empresaId,
        resumo: {
          id: eventoAoVivoIdSchema.parse(item.id),
          jornadaId: jornadaIdSchema.parse(`jornada-${item.jornada}`),
          titulo: item.titulo,
          inicio: item.inicio.toISOString(),
          duracaoMinutos: item.duracaoMinutos,
          modalidade: primeira.modalidade,
          local: item.local,
        },
      };
    }),
  ];
  const sessoes: SessaoMock[] = [
    ...agenda.sessoes.map((sessao) => ({
      empresaId: agenda.empresaId,
      link:
        sessao.id === "sessao-decidir-incompleto"
          ? "https://example.com/#sala-demo-decidir"
          : sessao.id === "sessao-conversas-ao-vivo"
            ? "https://example.com/#sala-demo-conversas"
            : null,
      sessao: {
        ...sessao,
        gravacaoId:
          sessao.id === "sessao-decidir-incompleto"
            ? arquivoMidiaIdSchema.parse("video-decisao-sob-pressao")
            : null,
      },
    })),
    ...dados.flatMap((item) =>
      item.sessoes.map((sessao) => ({
        empresaId: item.empresaId,
        link: sessao.link,
        sessao: {
          id: sessaoIdSchema.parse(sessao.id),
          eventoId: eventoAoVivoIdSchema.parse(item.id),
          titulo: sessao.titulo,
          inicio: sessao.inicio.toISOString(),
          fim: somar(sessao.inicio, sessao.minutos * MINUTO_MS).toISOString(),
          jornadaId: jornadaIdSchema.parse(`jornada-${item.jornada}`),
          cursoId: cursoIdSchema.parse(`curso-${sessao.curso}`),
          aulaId: aulaIdSchema.parse(`aula-${sessao.aula}`),
          modalidade: sessao.modalidade,
          sala: sessao.sala,
          gravacaoId:
            sessao.gravacao === null
              ? null
              : arquivoMidiaIdSchema.parse(sessao.gravacao),
        },
      })),
    ),
  ];
  const ingressos: IngressoMock[] = agenda.inscricoes.map((inscricao) => ({
    empresaId: inscricao.empresaId,
    usuarioId: inscricao.usuarioId,
    ingresso: {
      eventoId: inscricao.eventoId,
      codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
      confirmadoEm: inscricao.confirmadoEm,
      credenciadoEm: agenda.presencas.reduce<string | null>(
        (primeiro, item) => {
          const sessao = agenda.sessoes.find(
            (sessao) => sessao.id === item.presenca.sessaoId,
          );
          if (
            item.empresaId !== inscricao.empresaId ||
            item.usuarioId !== inscricao.usuarioId ||
            item.presenca.origem !== "qr_sala" ||
            sessao?.eventoId !== inscricao.eventoId ||
            sessao.modalidade === "online"
          )
            return primeiro;
          const instante = item.presenca.registradaEm;
          return primeiro === null ||
            Date.parse(instante) < Date.parse(primeiro)
            ? instante
            : primeiro;
        },
        null,
      ),
    },
  }));
  const presencas: PresencaMock[] = agenda.presencas.map((item) => ({
    ...item,
    presenca: { ...item.presenca },
  }));
  return { eventos, sessoes, ingressos, presencas };
};
