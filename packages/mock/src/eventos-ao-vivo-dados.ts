import {
  arquivoMidiaIdSchema,
  aulaIdSchema,
  codigoQrSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  usuarioIdSchema,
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

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");
const marina = usuarioIdSchema.parse("usuario-marina");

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

/**
 * A agenda com que o mock sobe, nos ids do catálogo e de Empresas: um
 * encontro online e uma oficina presencial acontecendo agora na Lumen, uma
 * live passada com presença; na Ponte, uma sessão presencial e um encontro
 * híbrido. As datas são relativas a quando o mock sobe.
 */
export const historiaEventosAoVivo = (agora: Date) => {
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
    }[];
  };
  const quinta = proximaOcorrencia(agora, 4, 22);
  // Em andamento: começou entre 20 e 49 minutos atrás, em horário redondo.
  const oficina = meiaHoraAntes(somar(agora, -20 * MINUTO_MS));
  const passada = new Date(agora.getTime() - 9 * DIA_MS);
  passada.setUTCHours(21, 30, 0, 0);
  const terca = proximaOcorrencia(agora, 2, 9);
  // Em andamento: começou entre 10 e 39 minutos atrás, em horário redondo.
  const hibrido = meiaHoraAntes(somar(agora, -10 * MINUTO_MS));

  const dados: Dados[] = [
    {
      empresaId: lumen,
      id: eventosDemonstracao.lumen.online.id,
      titulo: "Encontro ao vivo: conversas difíceis na prática",
      jornada: eventosDemonstracao.lumen.online.jornada,
      inicio: quinta,
      duracaoMinutos: 60,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-conversas-ao-vivo",
          titulo: "Roteiro para a conversa que você está adiando",
          curso: "conversas-dificeis",
          aula: "conversas-dificeis-01",
          inicio: quinta,
          minutos: 60,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-conversas",
        },
      ],
    },
    {
      empresaId: lumen,
      id: eventosDemonstracao.lumen.presencial.id,
      titulo: "Oficina presencial: foco no trabalho híbrido",
      jornada: eventosDemonstracao.lumen.presencial.jornada,
      inicio: oficina,
      duracaoMinutos: 130,
      local: "Sede da Lumen Energia, 4º andar",
      sessoes: [
        {
          id: "sessao-oficina-foco-abertura",
          titulo: "Abertura: o custo das interrupções",
          curso: "foco-e-atencao-no-trabalho-hibrido",
          aula: "foco-e-atencao-no-trabalho-hibrido-01",
          inicio: oficina,
          minutos: 60,
          modalidade: "presencial",
          sala: "Sala Ipê",
          link: null,
        },
        {
          id: "sessao-oficina-foco-pratica",
          titulo: "Prática: montar blocos de foco na agenda",
          curso: "foco-e-atencao-no-trabalho-hibrido",
          aula: "foco-e-atencao-no-trabalho-hibrido-02",
          inicio: somar(oficina, 70 * MINUTO_MS),
          minutos: 60,
          modalidade: "presencial",
          sala: "Sala Jatobá",
          link: null,
        },
      ],
    },
    {
      empresaId: lumen,
      id: eventosDemonstracao.lumen.passada.id,
      titulo: "Live: decidir com informação incompleta",
      jornada: eventosDemonstracao.lumen.passada.jornada,
      inicio: passada,
      duracaoMinutos: 45,
      local: "Sala online da plataforma",
      sessoes: [
        {
          id: "sessao-decidir-incompleto",
          titulo: "Perguntas e respostas com a turma",
          curso: "decisao-sob-pressao",
          aula: "decisao-sob-pressao-02",
          inicio: passada,
          minutos: 45,
          modalidade: "online",
          sala: null,
          link: "https://example.com/#sala-demo-decidir",
        },
      ],
    },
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
        },
      ],
    },
  ];

  const eventos: EventoMock[] = dados.map((item) => {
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
  });
  const sessoes: SessaoMock[] = dados.flatMap((item) =>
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
          item.id === eventosDemonstracao.lumen.passada.id
            ? arquivoMidiaIdSchema.parse("video-decisao-sob-pressao")
            : null,
      },
    })),
  );
  const confirmadoEm = somar(agora, -12 * DIA_MS).toISOString();
  const ingressos: IngressoMock[] = [
    eventosDemonstracao.lumen.presencial.id,
    eventosDemonstracao.lumen.passada.id,
    eventosDemonstracao.lumen.online.id,
  ].map((id) => ({
    empresaId: lumen,
    usuarioId: marina,
    ingresso: {
      eventoId: eventoAoVivoIdSchema.parse(id),
      codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
      confirmadoEm,
      credenciadoEm:
        id === eventosDemonstracao.lumen.presencial.id
          ? oficina.toISOString()
          : null,
    },
  }));
  const presencas: PresencaMock[] = [
    {
      empresaId: lumen,
      usuarioId: marina,
      presenca: {
        sessaoId: sessaoIdSchema.parse("sessao-decidir-incompleto"),
        registradaEm: somar(passada, 2 * MINUTO_MS).toISOString(),
        origem: "link",
        duracaoSegundos: 41 * 60,
      },
    },
  ];
  return { eventos, sessoes, ingressos, presencas };
};
