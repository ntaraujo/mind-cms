import {
  arquivoMidiaIdSchema,
  aulaIdSchema,
  codigoQrSchema,
  cursoIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  usuarioIdSchema,
  type EventoAoVivoResumo,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type SessaoAoVivo,
  type UsuarioId,
} from "@mind/contrato";

export type SessaoMock = SessaoAoVivo & { readonly link: string | null };
export type IngressoMock = {
  readonly usuarioId: UsuarioId;
  ingresso: IngressoAoVivo;
};
export type PresencaMock = {
  readonly usuarioId: UsuarioId;
  presenca: PresencaAoVivo;
};

export const historiaAoVivo = (hoje: number) => {
  const dia = 86_400_000;
  const minuto = 60_000;
  const jornadaId = jornadaIdSchema.parse("flow");
  const cursoId = cursoIdSchema.parse("flow-conversas-dificeis");
  const aluno = usuarioIdSchema.parse("aluno-demonstracao");

  const passado = {
    id: eventoAoVivoIdSchema.parse("live-feedback-sem-pressa"),
    titulo: "Live: feedback sem pressa",
    inicio: new Date(hoje - 7 * dia).toISOString(),
    duracaoMinutos: 45,
    modalidade: "online",
    local: "Sala online",
    jornadaId,
  } satisfies EventoAoVivoResumo;
  const futuro = {
    id: eventoAoVivoIdSchema.parse("live-conversas-dificeis"),
    titulo: "Live: um roteiro para conversas difíceis",
    inicio: new Date(hoje + 7 * dia).toISOString(),
    duracaoMinutos: 45,
    modalidade: "online",
    local: "Sala online",
    jornadaId,
  } satisfies EventoAoVivoResumo;
  const summit = {
    id: eventoAoVivoIdSchema.parse("summit-demonstracao"),
    titulo: "Encontro: aprendizado e confiança",
    inicio: new Date(hoje - 5 * minuto).toISOString(),
    duracaoMinutos: 60,
    modalidade: "presencial",
    local: "Centro de encontros fictício",
    jornadaId,
  } satisfies EventoAoVivoResumo;

  const sessaoPassada = sessaoIdSchema.parse("sessao-feedback-sem-pressa");
  const sessoes: SessaoMock[] = [
    {
      id: sessaoPassada,
      eventoId: passado.id,
      jornadaId,
      cursoId,
      aulaId: aulaIdSchema.parse("flow-conversas-dificeis-aula-1"),
      titulo: passado.titulo,
      modalidade: "online",
      inicio: passado.inicio,
      fim: new Date(Date.parse(passado.inicio) + 45 * minuto).toISOString(),
      sala: null,
      link: "https://aovivo.example.invalid/feedback",
      gravacaoId: arquivoMidiaIdSchema.parse("gravacao-demo-feedback"),
    },
    {
      id: sessaoIdSchema.parse("sessao-conversas-dificeis"),
      eventoId: futuro.id,
      jornadaId,
      cursoId,
      aulaId: aulaIdSchema.parse("flow-conversas-dificeis-aula-2"),
      titulo: futuro.titulo,
      modalidade: "online",
      inicio: futuro.inicio,
      fim: new Date(Date.parse(futuro.inicio) + 45 * minuto).toISOString(),
      sala: null,
      link: "https://aovivo.example.invalid/conversas",
      gravacaoId: null,
    },
    {
      id: sessaoIdSchema.parse("sessao-summit-demonstracao"),
      eventoId: summit.id,
      jornadaId,
      cursoId,
      aulaId: aulaIdSchema.parse("flow-conversas-dificeis-aula-3"),
      titulo: "Escuta e segurança nas equipes",
      modalidade: "presencial",
      inicio: summit.inicio,
      fim: new Date(Date.parse(summit.inicio) + 60 * minuto).toISOString(),
      sala: "Sala Ipê",
      link: null,
      gravacaoId: null,
    },
  ];
  const ingressos: IngressoMock[] = [passado, futuro, summit].map((evento) => ({
    usuarioId: aluno,
    ingresso: {
      eventoId: evento.id,
      codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
      confirmadoEm: new Date(hoje - 14 * dia).toISOString(),
      credenciadoEm: evento.id === summit.id ? summit.inicio : null,
    },
  }));
  const presencas: PresencaMock[] = [
    {
      usuarioId: aluno,
      presenca: {
        sessaoId: sessaoPassada,
        registradaEm: passado.inicio,
        origem: "webhook",
        duracaoSegundos: 2_400,
      },
    },
  ];
  return { eventos: [passado, futuro, summit], sessoes, ingressos, presencas };
};
