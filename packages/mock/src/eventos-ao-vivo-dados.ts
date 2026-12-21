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
    }[];
  };
  const passada = new Date(agora.getTime() - 9 * DIA_MS);
  passada.setUTCHours(21, 30, 0, 0);
  const terca = proximaOcorrencia(agora, 2, 9);
  // Em andamento: começou entre 10 e 39 minutos atrás, em horário redondo.
  const hibrido = meiaHoraAntes(somar(agora, -10 * MINUTO_MS));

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
          gravacaoId: null,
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
