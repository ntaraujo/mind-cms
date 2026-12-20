import {
  aulaIdSchema,
  codigoQrSchema,
  contrato,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  usuarioIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoAoVivoId,
  type EventoAoVivoResumo,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type QrSala,
  type SessaoAoVivo,
  type SessaoId,
  type UsuarioId,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { EmpresasMock } from "./empresas";
import type { SaidaEventos } from "./saida";

const MINUTO_MS = 60_000;
const DIA_MS = 24 * 60 * MINUTO_MS;
/** O QR da sala troca a cada cinco minutos; o anterior ainda vale na virada. */
const JANELA_QR_MS = 5 * MINUTO_MS;
/** O link da sala online abre quinze minutos antes do início. */
const ABERTURA_LINK_MS = 15 * MINUTO_MS;

interface SessaoMock {
  readonly empresaId: EmpresaId;
  sessao: SessaoAoVivo;
  readonly link: string | null;
  /** Segredo da sala, que gera o QR de cada janela de tempo. */
  readonly segredo: string;
}

interface EventoMock {
  readonly empresaId: EmpresaId;
  readonly resumo: EventoAoVivoResumo;
}

interface IngressoMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  ingresso: IngressoAoVivo;
}

interface PresencaMock {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
  presenca: PresencaAoVivo;
}

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");
const marina = usuarioIdSchema.parse("usuario-marina");

const proximaOcorrencia = (agora: Date, diaDaSemana: number, hora: number) => {
  const data = new Date(agora);
  data.setHours(hora, 0, 0, 0);
  data.setDate(data.getDate() + ((diaDaSemana - data.getDay() + 7) % 7));
  if (data.getTime() <= agora.getTime()) data.setDate(data.getDate() + 7);
  return data;
};

const somar = (data: Date, ms: number) => new Date(data.getTime() + ms);

/**
 * A agenda com que o mock sobe, nos ids do catálogo e de Empresas: um
 * encontro online e uma oficina presencial acontecendo agora na Lumen, uma
 * live passada com presença; na Ponte, uma sessão presencial e um encontro
 * híbrido. As datas são relativas a quando o mock sobe.
 */
const historia = (agora: Date) => {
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
  const quinta = proximaOcorrencia(agora, 4, 19);
  const oficina = new Date(agora.getTime() - 20 * MINUTO_MS);
  const passada = new Date(agora.getTime() - 9 * DIA_MS);
  passada.setHours(18, 30, 0, 0);
  const terca = proximaOcorrencia(agora, 2, 9);
  const hibrido = new Date(agora.getTime() + 10 * DIA_MS);
  hibrido.setHours(16, 0, 0, 0);

  const dados: Dados[] = [
    {
      empresaId: lumen,
      id: "evento-conversas-ao-vivo",
      titulo: "Encontro ao vivo: conversas difíceis na prática",
      jornada: "flow",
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
          link: "https://meet.jit.si/trilhas-lumen-conversas-dificeis",
        },
      ],
    },
    {
      empresaId: lumen,
      id: "evento-oficina-foco",
      titulo: "Oficina presencial: foco no trabalho híbrido",
      jornada: "flow",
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
      id: "evento-decidir-incompleto",
      titulo: "Live: decidir com informação incompleta",
      jornada: "flow",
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
          link: "https://meet.jit.si/trilhas-lumen-decidir-incompleto",
        },
      ],
    },
    {
      empresaId: ponte,
      id: "evento-seguranca-presencial",
      titulo: "Sessão presencial: segurança psicológica no time",
      jornada: "mastery",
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
      id: "evento-riscos-conversa-aberta",
      titulo: "Riscos psicossociais: conversa aberta com a liderança",
      jornada: "focus",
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
          link: "https://meet.jit.si/trilhas-ponte-riscos-psicossociais",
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
      // Na história, o segredo é fixo por sessão: a tela da sala e o celular
      // do aluno rodam cada um o seu mock e precisam chegar ao mesmo código.
      // No servidor ele fica guardado no Durable Object da sessão.
      segredo: `sala:${sessao.id}`,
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
  );
  const confirmadoEm = somar(agora, -12 * DIA_MS).toISOString();
  const ingressos: IngressoMock[] = [
    "evento-oficina-foco",
    "evento-decidir-incompleto",
  ].map((id) => ({
    empresaId: lumen,
    usuarioId: marina,
    ingresso: {
      eventoId: eventoAoVivoIdSchema.parse(id),
      codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
      confirmadoEm,
      credenciadoEm: null,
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

/** Hexadecimal do SHA-256, para derivar o código de cada janela do QR. */
const codigoDaJanela = async (segredo: string, janela: number) => {
  const bytes = new TextEncoder().encode(`${segredo}:${janela}`);
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(resumo.slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  // Formato de UUID v4, que é o que o contrato aceita como código de QR.
  const variante = ((Number.parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(
    16,
  );
  return codigoQrSchema.parse(
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
  );
};

const ordemPorInicio = <T extends { readonly inicio: string }>(a: T, b: T) =>
  Date.parse(a.inicio) - Date.parse(b.inicio);

/**
 * Eventos ao vivo em memória. Cada empresa só vê a própria agenda, e só os
 * encontros ligados ao pacote que contratou.
 */
export const criarMockEventosAoVivo = (
  { autenticada, comChaveApi }: Definidores,
  empresas: EmpresasMock,
  saida: SaidaEventos,
) => {
  const dados = historia(new Date());
  const { eventos, sessoes, ingressos, presencas } = dados;

  // A história entra na saída como aconteceu: agenda, inscrições e
  // presenças, para quem consome os eventos montar o próprio estado.
  for (const evento of eventos) {
    saida.registrar(evento.empresaId, new Date(), {
      tipo: "evento.agendado",
      payload: evento.resumo,
    });
  }
  for (const { empresaId, usuarioId, ingresso } of ingressos) {
    const evento = eventos.find((item) => item.resumo.id === ingresso.eventoId);
    if (evento === undefined) {
      throw new Error(
        `Ingresso para evento fora da história: ${ingresso.eventoId}`,
      );
    }
    saida.registrar(empresaId, new Date(ingresso.confirmadoEm), {
      tipo: "inscricao.confirmada",
      payload: {
        eventoId: ingresso.eventoId,
        jornadaId: evento.resumo.jornadaId,
        usuarioId,
      },
    });
  }
  for (const { empresaId, usuarioId, presenca } of presencas) {
    const sessao = sessoes.find((item) => item.sessao.id === presenca.sessaoId);
    if (sessao === undefined) {
      throw new Error(
        `Presença em sessão fora da história: ${presenca.sessaoId}`,
      );
    }
    saida.registrar(empresaId, new Date(presenca.registradaEm), {
      tipo: "presenca.registrada",
      payload: {
        eventoId: sessao.sessao.eventoId,
        jornadaId: sessao.sessao.jornadaId,
        usuarioId,
        aulaId: sessao.sessao.aulaId,
        cursoId: sessao.sessao.cursoId,
      },
    });
  }

  const noPacote = (empresaId: EmpresaId, evento: EventoMock) => {
    const empresa = empresas.get(empresaId);
    if (empresa === undefined) return false;
    return (
      evento.empresaId === empresaId &&
      (empresa.pacote.jornadas.includes(evento.resumo.jornadaId) ||
        sessoes.some(
          (sessao) =>
            sessao.sessao.eventoId === evento.resumo.id &&
            empresa.pacote.cursos.includes(sessao.sessao.cursoId),
        ))
    );
  };

  const eventoVisivel = (empresaId: EmpresaId, eventoId: EventoAoVivoId) =>
    eventos.find(
      (evento) => evento.resumo.id === eventoId && noPacote(empresaId, evento),
    );

  const sessaoVisivel = (empresaId: EmpresaId, sessaoId: SessaoId) => {
    const sessao = sessoes.find((item) => item.sessao.id === sessaoId);
    if (sessao === undefined) return undefined;
    return eventoVisivel(empresaId, sessao.sessao.eventoId) === undefined
      ? undefined
      : sessao;
  };

  const ingressoDe = (
    contexto: ContextoAutenticado,
    eventoId: EventoAoVivoId,
  ) =>
    ingressos.find(
      (item) =>
        item.empresaId === contexto.empresaId &&
        item.usuarioId === contexto.usuarioId &&
        item.ingresso.eventoId === eventoId,
    );

  const terminou = (evento: EventoMock, agora: Date) =>
    Date.parse(evento.resumo.inicio) +
      evento.resumo.duracaoMinutos * MINUTO_MS <=
    agora.getTime();

  /**
   * Confirmar presença: gera o ingresso na primeira vez e devolve o mesmo
   * nas seguintes. Evento encerrado não aceita inscrição.
   */
  const confirmarPresenca = (
    contexto: ContextoAutenticado,
    eventoId: EventoAoVivoId,
    agora: Date,
  ): IngressoAoVivo | "nao_encontrado" | "encerrado" => {
    const evento = eventoVisivel(contexto.empresaId, eventoId);
    if (evento === undefined) return "nao_encontrado";
    const existente = ingressoDe(contexto, eventoId);
    if (existente !== undefined) return existente.ingresso;
    if (terminou(evento, agora)) return "encerrado";
    const ingresso: IngressoAoVivo = {
      eventoId,
      codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
      confirmadoEm: agora.toISOString(),
      credenciadoEm: null,
    };
    ingressos.push({
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      ingresso,
    });
    saida.registrar(contexto.empresaId, agora, {
      tipo: "inscricao.confirmada",
      payload: {
        eventoId,
        jornadaId: evento.resumo.jornadaId,
        usuarioId: contexto.usuarioId,
      },
    });
    return ingresso;
  };

  const registrarPresenca = (
    contexto: { empresaId: EmpresaId; usuarioId: UsuarioId },
    sessao: SessaoMock,
    nova: PresencaAoVivo,
    agora: Date,
  ): PresencaAoVivo => {
    const atual = presencas.find(
      (item) =>
        item.empresaId === contexto.empresaId &&
        item.usuarioId === contexto.usuarioId &&
        item.presenca.sessaoId === sessao.sessao.id,
    );
    if (atual !== undefined) {
      const { duracaoSegundos } = nova;
      if (
        duracaoSegundos !== null &&
        (atual.presenca.duracaoSegundos === null ||
          duracaoSegundos > atual.presenca.duracaoSegundos)
      ) {
        atual.presenca = { ...atual.presenca, duracaoSegundos };
      }
      return atual.presenca;
    }
    presencas.push({ ...contexto, presenca: nova });
    saida.registrar(contexto.empresaId, agora, {
      tipo: "presenca.registrada",
      payload: {
        eventoId: sessao.sessao.eventoId,
        jornadaId: sessao.sessao.jornadaId,
        usuarioId: contexto.usuarioId,
        aulaId: sessao.sessao.aulaId,
        cursoId: sessao.sessao.cursoId,
      },
    });
    return nova;
  };

  const qrAtual = async (sessao: SessaoMock, agora: Date): Promise<QrSala> => {
    const janela = Math.floor(agora.getTime() / JANELA_QR_MS);
    return {
      sessaoId: sessao.sessao.id,
      codigoQr: await codigoDaJanela(sessao.segredo, janela),
      expiraEm: new Date((janela + 1) * JANELA_QR_MS).toISOString(),
    };
  };

  const dentroDaSessao = (sessao: SessaoMock, agora: Date, antes: number) =>
    agora.getTime() >= Date.parse(sessao.sessao.inicio) - antes &&
    agora.getTime() < Date.parse(sessao.sessao.fim);

  const exigirPlataforma = (
    contexto: ContextoAutenticado,
    erro: () => Error,
  ) => {
    if (!contexto.papeis.includes("plataforma")) throw erro();
  };

  const rotas = contrato.eventosAoVivo;

  const roteador = {
    agenda: autenticada(rotas.agenda).handler(({ context }) =>
      eventos
        .filter((evento) => noPacote(context.empresaId, evento))
        .map((evento) => evento.resumo)
        .sort(ordemPorInicio),
    ),
    detalhe: autenticada(rotas.detalhe).handler(
      ({ context, input, errors }) => {
        const evento = eventoVisivel(context.empresaId, input.eventoId);
        if (evento === undefined) throw errors.NAO_ENCONTRADO();
        return {
          ...evento.resumo,
          sessoes: sessoes
            .filter((item) => item.sessao.eventoId === input.eventoId)
            .map((item) => item.sessao)
            .sort(ordemPorInicio),
        };
      },
    ),
    criarEvento: autenticada(rotas.criarEvento).handler(
      ({ context, input, errors }) => {
        exigirPlataforma(context, errors.SEM_PERMISSAO);
        const resumo: EventoAoVivoResumo = {
          ...input,
          id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
        };
        const agora = new Date();
        eventos.push({ empresaId: context.empresaId, resumo });
        saida.registrar(context.empresaId, agora, {
          tipo: "evento.agendado",
          payload: resumo,
        });
        return resumo;
      },
    ),
    criarSessao: autenticada(rotas.criarSessao).handler(
      ({ context, input, errors }) => {
        exigirPlataforma(context, errors.SEM_PERMISSAO);
        if (eventoVisivel(context.empresaId, input.eventoId) === undefined) {
          throw errors.NAO_ENCONTRADO();
        }
        const { link, ...dadosSessao } = input;
        const sessao: SessaoAoVivo = {
          ...dadosSessao,
          id: sessaoIdSchema.parse(crypto.randomUUID()),
          gravacaoId: null,
        };
        sessoes.push({
          empresaId: context.empresaId,
          sessao,
          link,
          segredo: crypto.randomUUID(),
        });
        return sessao;
      },
    ),
    inscrever: autenticada(rotas.inscrever).handler(
      ({ context, input, errors }) => {
        const resultado = confirmarPresenca(
          context,
          input.eventoId,
          new Date(),
        );
        if (resultado === "nao_encontrado") throw errors.NAO_ENCONTRADO();
        if (resultado === "encerrado") {
          throw errors.CONFLITO({ message: "Este encontro já terminou" });
        }
        return resultado;
      },
    ),
    ingresso: autenticada(rotas.ingresso).handler(
      ({ context, input, errors }) => {
        if (eventoVisivel(context.empresaId, input.eventoId) === undefined) {
          throw errors.NAO_ENCONTRADO();
        }
        const ingresso = ingressoDe(context, input.eventoId);
        if (ingresso === undefined) {
          throw errors.NAO_ENCONTRADO({
            message: "Você ainda não confirmou presença neste encontro",
          });
        }
        return ingresso.ingresso;
      },
    ),
    credenciar: autenticada(rotas.credenciar).handler(
      ({ context, input, errors }) => {
        exigirPlataforma(context, errors.SEM_PERMISSAO);
        const registro = ingressos.find(
          (item) =>
            item.empresaId === context.empresaId &&
            item.ingresso.eventoId === input.eventoId &&
            item.ingresso.codigoQr === input.codigoQr,
        );
        if (registro === undefined) throw errors.NAO_ENCONTRADO();
        if (registro.ingresso.credenciadoEm === null) {
          registro.ingresso = {
            ...registro.ingresso,
            credenciadoEm: new Date().toISOString(),
          };
        }
        return registro.ingresso;
      },
    ),
    qrSala: autenticada(rotas.qrSala).handler(
      async ({ context, input, errors }) => {
        exigirPlataforma(context, errors.SEM_PERMISSAO);
        const sessao = sessaoVisivel(context.empresaId, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const agora = new Date();
        if (sessao.sessao.sala === null || !dentroDaSessao(sessao, agora, 0)) {
          throw errors.CONFLITO({
            message: "O QR da sala só existe no horário da sessão presencial",
          });
        }
        return qrAtual(sessao, agora);
      },
    ),
    registrarPresencaQr: autenticada(rotas.registrarPresencaQr).handler(
      async ({ context, input, errors }) => {
        const sessao = sessaoVisivel(context.empresaId, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const agora = new Date();
        if (sessao.sessao.sala === null || !dentroDaSessao(sessao, agora, 0)) {
          throw errors.CONFLITO({
            message: "A presença por QR só vale no horário da sessão",
          });
        }
        const janela = Math.floor(agora.getTime() / JANELA_QR_MS);
        const validos = await Promise.all([
          codigoDaJanela(sessao.segredo, janela),
          codigoDaJanela(sessao.segredo, janela - 1),
        ]);
        if (!validos.includes(input.codigoQr)) {
          throw errors.CONFLITO({
            message:
              "Este QR não é o da sala agora. Leia o QR que está na tela da sala.",
          });
        }
        return registrarPresenca(
          context,
          sessao,
          {
            sessaoId: sessao.sessao.id,
            registradaEm: agora.toISOString(),
            origem: "qr_sala",
            duracaoSegundos: null,
          },
          agora,
        );
      },
    ),
    abrirLink: autenticada(rotas.abrirLink).handler(
      ({ context, input, errors }) => {
        const sessao = sessaoVisivel(context.empresaId, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const agora = new Date();
        if (sessao.link === null) {
          throw errors.CONFLITO({ message: "Esta sessão não tem sala online" });
        }
        if (!dentroDaSessao(sessao, agora, ABERTURA_LINK_MS)) {
          throw errors.CONFLITO({
            message: "A sala online abre 15 minutos antes do início",
          });
        }
        const presenca = registrarPresenca(
          context,
          sessao,
          {
            sessaoId: sessao.sessao.id,
            registradaEm: agora.toISOString(),
            origem: "link",
            duracaoSegundos: null,
          },
          agora,
        );
        return { link: sessao.link, presenca };
      },
    ),
    webhookVideo: comChaveApi(rotas.webhookVideo).handler(
      ({ context, input, errors }) => {
        if (!context.escopos.includes("eventos:presenca")) {
          throw errors.SEM_PERMISSAO();
        }
        const sessao = sessaoVisivel(context.empresaId, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        return registrarPresenca(
          { empresaId: context.empresaId, usuarioId: input.usuarioId },
          sessao,
          {
            sessaoId: sessao.sessao.id,
            registradaEm: input.entradaEm,
            origem: "webhook",
            duracaoSegundos: input.duracaoSegundos,
          },
          new Date(),
        );
      },
    ),
    anexarGravacao: autenticada(rotas.anexarGravacao).handler(
      ({ context, input, errors }) => {
        exigirPlataforma(context, errors.SEM_PERMISSAO);
        const sessao = sessaoVisivel(context.empresaId, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const agora = new Date();
        sessao.sessao = { ...sessao.sessao, gravacaoId: input.arquivoId };
        saida.registrar(context.empresaId, agora, {
          tipo: "gravacao.anexada",
          payload: {
            sessaoId: sessao.sessao.id,
            eventoId: sessao.sessao.eventoId,
            jornadaId: sessao.sessao.jornadaId,
            cursoId: sessao.sessao.cursoId,
            aulaId: sessao.sessao.aulaId,
            titulo: sessao.sessao.titulo,
            arquivoId: input.arquivoId,
          },
        });
        return sessao.sessao;
      },
    ),
  };

  return roteador;
};
