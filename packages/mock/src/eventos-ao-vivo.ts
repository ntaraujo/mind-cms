import type { SaidaEventos } from "./saida";
import {
  codigoQrSchema,
  escopoPresencaVideo,
  eventoEncerrado,
  eventoNoPacote,
  linkEmHorario,
  sessaoNoPacote,
  eventoAoVivoIdSchema,
  sessaoIdSchema,
  eventosAoVivoContrato,
  type ContextoAutenticado,
  type ClienteContrato,
  type Empresa,
  type EmpresaId,
  type EventoAoVivoId,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type QrSala,
  type SessaoId,
  type SessaoAoVivo,
  type UsuarioId,
} from "@mind/contrato";

import { paginar } from "./paginacao";
import type {
  eventoAgendadoPayloadSchema,
  gravacaoAnexadaPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  presencaRegistradaPayloadSchema,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import {
  historiaEventosAoVivo,
  type EventoMock,
  type SessaoMock,
} from "./eventos-ao-vivo-dados";

const MINUTO = 60_000;
const PERIODO_QR = 3 * MINUTO;

export type FatoEventosAoVivo =
  | {
      tipo: "evento.agendado";
      payload: ReturnType<typeof eventoAgendadoPayloadSchema.parse>;
    }
  | {
      tipo: "inscricao.confirmada";
      payload: ReturnType<typeof inscricaoConfirmadaPayloadSchema.parse>;
    }
  | {
      tipo: "presenca.registrada";
      payload: ReturnType<typeof presencaRegistradaPayloadSchema.parse>;
    }
  | {
      tipo: "gravacao.anexada";
      payload: ReturnType<typeof gravacaoAnexadaPayloadSchema.parse>;
    };

type LerPacote = (id: EmpresaId) => Empresa["pacote"] | undefined;
type RegistrarFato = (
  empresaId: EmpresaId,
  em: Date,
  fato: FatoEventosAoVivo,
) => void;

/** Código público e descartável, só para a história fictícia do navegador. */
const codigoDaJanela = async (sessao: SessaoMock, janela: number) => {
  const bytes = new TextEncoder().encode(
    `mock-eventos:${sessao.empresaId}:${sessao.sessao.id}:${janela}`,
  );
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(resumo.slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const variante = ((Number.parseInt(hex.charAt(16), 16) & 3) | 8).toString(16);
  return codigoQrSchema.parse(
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
  );
};

const ordenar = <T extends { inicio: string; id: string }>(a: T, b: T) =>
  Date.parse(a.inicio) - Date.parse(b.inicio) || a.id.localeCompare(b.id);

export const criarMockEventosAoVivo = (
  { autenticada, comChaveApi }: Definidores,
  lerPacote: LerPacote,
  registrarFato: RegistrarFato,
  ouvir: SaidaEventos["ouvir"],
  alunoDaEmpresa: (empresaId: EmpresaId, usuarioId: UsuarioId) => boolean,
  empresaExiste: (empresaId: EmpresaId) => Promise<boolean>,
  verificarGravacao: ClienteContrato["midia"]["verificarGravacao"],
) => {
  const inicioDemo = new Date();
  const historia = historiaEventosAoVivo(inicioDemo);
  const { eventos, sessoes } = historia;
  let { ingressos, presencas } = historia;
  ouvir((evento) => {
    if (evento.tipo !== "privacidade.exclusao_solicitada") return;
    const { usuarioId } = evento.payload;
    ingressos = ingressos.filter(
      (item) =>
        item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
    );
    presencas = presencas.filter(
      (item) =>
        item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
    );
  });
  for (const { empresaId, resumo } of eventos) {
    registrarFato(empresaId, inicioDemo, {
      tipo: "evento.agendado",
      payload: resumo,
    });
  }

  const sessoesDoEvento = ({ empresaId, resumo }: EventoMock) =>
    sessoes.filter(
      (item) =>
        item.empresaId === empresaId && item.sessao.eventoId === resumo.id,
    );

  const eventosVisiveis = (
    contexto: ContextoAutenticado,
    modo: "leitura" | "aluno",
    empresaNaoEncontrada: () => Error,
  ) => {
    const daEmpresa = eventos.filter(
      ({ empresaId }) => empresaId === contexto.empresaId,
    );
    if (modo === "leitura" && contexto.papeis.includes("plataforma")) {
      return daEmpresa.map((evento) => ({
        evento,
        sessoes: sessoesDoEvento(evento),
      }));
    }
    const pacote = lerPacote(contexto.empresaId);
    if (pacote === undefined) throw empresaNaoEncontrada();
    return daEmpresa.flatMap((evento) => {
      const sessoes = sessoesDoEvento(evento);
      if (
        !eventoNoPacote(
          pacote,
          evento.resumo,
          sessoes.map(({ sessao }) => sessao),
        )
      ) {
        return [];
      }
      return [
        {
          evento,
          sessoes: sessoes.filter(({ sessao }) =>
            sessaoNoPacote(pacote, sessao),
          ),
        },
      ];
    });
  };

  const eventoVisivel = (
    contexto: ContextoAutenticado,
    id: EventoAoVivoId,
    modo: "leitura" | "aluno",
    empresaNaoEncontrada: () => Error,
  ) =>
    eventosVisiveis(contexto, modo, empresaNaoEncontrada).find(
      ({ evento }) => evento.resumo.id === id,
    );

  const sessaoVisivel = (
    contexto: ContextoAutenticado,
    id: SessaoId,
    empresaNaoEncontrada: () => Error,
  ) =>
    eventosVisiveis(contexto, "aluno", empresaNaoEncontrada)
      .flatMap(({ sessoes }) => sessoes)
      .find(({ sessao }) => sessao.id === id);

  const eventoDaEmpresa = (empresaId: EmpresaId, id: EventoAoVivoId) =>
    eventos.find(
      (item) => item.empresaId === empresaId && item.resumo.id === id,
    );

  const sessaoDaEmpresa = (empresaId: EmpresaId, id: SessaoId) =>
    sessoes.find(
      (item) => item.empresaId === empresaId && item.sessao.id === id,
    );

  const ingressoDe = (
    { empresaId, usuarioId }: ContextoAutenticado,
    eventoId: EventoAoVivoId,
  ) =>
    ingressos.find(
      (i) =>
        i.empresaId === empresaId &&
        i.usuarioId === usuarioId &&
        i.ingresso.eventoId === eventoId,
    )?.ingresso;

  const novaPresenca = (
    {
      empresaId,
      usuarioId,
    }: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
    { sessao }: SessaoMock,
    origem: PresencaAoVivo["origem"],
    agora: Date,
    duracaoSegundos: PresencaAoVivo["duracaoSegundos"],
  ): PresencaAoVivo => {
    const atual = presencas.find(
      (item) =>
        item.empresaId === empresaId &&
        item.usuarioId === usuarioId &&
        item.presenca.sessaoId === sessao.id,
    );
    if (atual !== undefined) {
      if (
        duracaoSegundos !== null &&
        (atual.presenca.duracaoSegundos === null ||
          duracaoSegundos > atual.presenca.duracaoSegundos)
      ) {
        atual.presenca = { ...atual.presenca, duracaoSegundos };
      }
      return atual.presenca;
    }
    const presenca: PresencaAoVivo = {
      sessaoId: sessao.id,
      registradaEm: agora.toISOString(),
      origem,
      duracaoSegundos,
    };
    presencas.push({ empresaId, usuarioId, presenca });
    const { eventoId, jornadaId, cursoId, aulaId } = sessao;
    registrarFato(empresaId, agora, {
      tipo: "presenca.registrada",
      payload: { eventoId, jornadaId, cursoId, aulaId, usuarioId },
    });
    return presenca;
  };

  const qrDaSala = async (
    item: SessaoMock,
    agora: number,
  ): Promise<QrSala | null> => {
    const { inicio, fim, sala, id: sessaoId } = item.sessao;
    const fimMs = Date.parse(fim);
    if (sala === null || agora < Date.parse(inicio) || agora >= fimMs)
      return null;
    const janela = Math.floor(agora / PERIODO_QR);
    const validade = Math.min((janela + 1) * PERIODO_QR, fimMs);
    const codigoQr = await codigoDaJanela(item, janela);
    return { sessaoId, codigoQr, expiraEm: new Date(validade).toISOString() };
  };

  const autorizarAlvo = async (
    contexto: ContextoAutenticado,
    empresaId: EmpresaId,
    errors: { SEM_PERMISSAO: () => Error; NAO_ENCONTRADO: () => Error },
  ) => {
    if (!contexto.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
    if (!(await empresaExiste(empresaId))) throw errors.NAO_ENCONTRADO();
  };

  const rotas = eventosAoVivoContrato;
  const router = {
    agenda: autenticada(rotas.agenda).handler(
      async ({ context, errors, input }) => {
        const agoraMs = Date.now();
        if ("empresaId" in input) {
          await autorizarAlvo(context, input.empresaId, errors);
          return eventos
            .filter(({ empresaId }) => empresaId === input.empresaId)
            .map(({ resumo }) => resumo)
            .filter((resumo) => !eventoEncerrado(resumo, agoraMs))
            .sort(ordenar);
        }
        if (context.papeis.length === 0) throw errors.SEM_PERMISSAO();
        return eventosVisiveis(context, "leitura", errors.NAO_ENCONTRADO)
          .map(({ evento }) => evento.resumo)
          .filter((resumo) => !eventoEncerrado(resumo, agoraMs))
          .sort(ordenar);
      },
    ),
    encerrados: autenticada(rotas.encerrados).handler(
      ({ context, errors, input }) => {
        if (context.papeis.length === 0) throw errors.SEM_PERMISSAO();
        const agoraMs = Date.now();
        return paginar(
          eventosVisiveis(context, "leitura", errors.NAO_ENCONTRADO)
            .map(({ evento }) => evento.resumo)
            .filter((resumo) => eventoEncerrado(resumo, agoraMs)),
          (resumo) => ({ instante: resumo.inicio, id: resumo.id }),
          input,
        );
      },
    ),
    daEmpresa: autenticada(rotas.daEmpresa).handler(({ context, errors }) => {
      if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
      return eventos
        .filter(({ empresaId }) => empresaId === context.empresaId)
        .map(({ resumo }) => resumo)
        .sort(ordenar);
    }),
    detalhe: autenticada(rotas.detalhe).handler(
      async ({ context, input, errors }) => {
        if (context.papeis.length === 0) throw errors.SEM_PERMISSAO();
        const dados =
          "empresaId" in input
            ? await autorizarAlvo(context, input.empresaId, errors).then(() => {
                const evento = eventoDaEmpresa(input.empresaId, input.eventoId);
                return evento === undefined
                  ? undefined
                  : { evento, sessoes: sessoesDoEvento(evento) };
              })
            : eventoVisivel(
                context,
                input.eventoId,
                "leitura",
                errors.NAO_ENCONTRADO,
              );
        if (dados === undefined) throw errors.NAO_ENCONTRADO();
        return {
          ...dados.evento.resumo,
          sessoes: dados.sessoes.map(({ sessao }) => sessao).sort(ordenar),
        };
      },
    ),
    criarEvento: autenticada(rotas.criarEvento).handler(
      async ({ context, input, errors }) => {
        const { empresaId, ...dados } = input;
        await autorizarAlvo(context, empresaId, errors);
        const resumo = {
          ...dados,
          id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
        };
        eventos.push({ empresaId, resumo });
        registrarFato(empresaId, new Date(), {
          tipo: "evento.agendado",
          payload: resumo,
        });
        return resumo;
      },
    ),
    criarSessao: autenticada(rotas.criarSessao).handler(
      async ({ context, input, errors }) => {
        const { empresaId, link, ...dados } = input;
        await autorizarAlvo(context, empresaId, errors);
        if (eventoDaEmpresa(empresaId, input.eventoId) === undefined) {
          throw errors.NAO_ENCONTRADO();
        }
        const sessao: SessaoAoVivo = {
          ...dados,
          id: sessaoIdSchema.parse(crypto.randomUUID()),
          gravacaoId: null,
        };
        sessoes.push({ empresaId, sessao, link });
        return sessao;
      },
    ),
    inscrever: autenticada(rotas.inscrever).handler(
      ({ context, input, errors, signal }) => {
        signal?.throwIfAborted();
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const { eventoId } = input;
        const dados = eventoVisivel(
          context,
          eventoId,
          "aluno",
          errors.NAO_ENCONTRADO,
        );
        if (dados === undefined) throw errors.NAO_ENCONTRADO();
        const existente = ingressoDe(context, eventoId);
        if (existente !== undefined) return existente;
        const agora = new Date();
        const { jornadaId } = dados.evento.resumo;
        if (eventoEncerrado(dados.evento.resumo, agora.getTime())) {
          throw errors.CONFLITO({ message: "Este encontro já terminou" });
        }
        const ingresso: IngressoAoVivo = {
          eventoId,
          codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
          confirmadoEm: agora.toISOString(),
          credenciadoEm: null,
        };
        const { empresaId, usuarioId } = context;
        ingressos.push({ empresaId, usuarioId, ingresso });
        registrarFato(empresaId, agora, {
          tipo: "inscricao.confirmada",
          payload: { eventoId, jornadaId, usuarioId },
        });
        return ingresso;
      },
    ),
    ingresso: autenticada(rotas.ingresso).handler(
      ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        if (
          eventoVisivel(
            context,
            input.eventoId,
            "aluno",
            errors.NAO_ENCONTRADO,
          ) === undefined
        )
          throw errors.NAO_ENCONTRADO();
        const ingresso = ingressoDe(context, input.eventoId);
        if (ingresso === undefined) throw errors.NAO_ENCONTRADO();
        return ingresso;
      },
    ),
    credenciar: autenticada(rotas.credenciar).handler(
      async ({ context, input, errors }) => {
        await autorizarAlvo(context, input.empresaId, errors);
        const registro = ingressos.find(
          ({ empresaId, ingresso }) =>
            empresaId === input.empresaId &&
            ingresso.eventoId === input.eventoId &&
            ingresso.codigoQr === input.codigoQr,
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
        const empresaAlvo =
          "empresaId" in input ? input.empresaId : context.empresaId;
        if ("empresaId" in input) {
          await autorizarAlvo(context, empresaAlvo, errors);
        } else if (!context.papeis.includes("plataforma")) {
          throw errors.SEM_PERMISSAO();
        }
        const sessao = sessaoDaEmpresa(empresaAlvo, input.sessaoId);
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const qr = await qrDaSala(sessao, Date.now());
        if (qr === null)
          throw errors.CONFLITO({
            message: "O QR da sala só existe no horário da sessão presencial",
          });
        return qr;
      },
    ),
    registrarPresencaQr: autenticada(rotas.registrarPresencaQr).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const sessao = sessaoVisivel(
          context,
          input.sessaoId,
          errors.NAO_ENCONTRADO,
        );
        if (sessao === undefined) throw errors.NAO_ENCONTRADO();
        const agora = new Date();
        const qr = await qrDaSala(sessao, agora.getTime());
        if (
          qr === null ||
          qr.codigoQr !== input.codigoQr ||
          Date.now() >= Date.parse(qr.expiraEm)
        ) {
          throw errors.CONFLITO({
            message: "Este QR não está vigente para esta sala",
          });
        }
        return novaPresenca(context, sessao, "qr_sala", agora, null);
      },
    ),
    abrirLink: autenticada(rotas.abrirLink).handler(
      ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const item = sessaoVisivel(
          context,
          input.sessaoId,
          errors.NAO_ENCONTRADO,
        );
        if (item === undefined) throw errors.NAO_ENCONTRADO();
        const { link, sessao } = item;
        if (link === null)
          throw errors.CONFLITO({ message: "Esta sessão não tem sala online" });
        const agora = new Date();
        if (!linkEmHorario(sessao, agora.getTime())) {
          throw errors.CONFLITO({
            message:
              "A sala online fica disponível dos 15 minutos antes do início até o fim da sessão",
          });
        }
        return {
          link,
          presenca: novaPresenca(context, item, "link", agora, null),
        };
      },
    ),
    webhookVideo: comChaveApi(rotas.webhookVideo).handler(
      ({ context, input, errors }) => {
        if (!context.escopos.includes(escopoPresencaVideo))
          throw errors.SEM_PERMISSAO();
        const item = sessaoDaEmpresa(context.empresaId, input.sessaoId);
        if (
          item === undefined ||
          !alunoDaEmpresa(context.empresaId, input.usuarioId)
        )
          throw errors.NAO_ENCONTRADO();
        if (item.link === null)
          throw errors.CONFLITO({ message: "Esta sessão não tem sala online" });
        return novaPresenca(
          { empresaId: context.empresaId, usuarioId: input.usuarioId },
          item,
          "webhook",
          new Date(input.entradaEm),
          input.duracaoSegundos,
        );
      },
    ),
    anexarGravacao: autenticada(rotas.anexarGravacao).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("plataforma"))
          throw errors.SEM_PERMISSAO();
        await verificarGravacao({
          empresaId: input.empresaId,
          arquivoId: input.arquivoId,
        });
        const item = sessaoDaEmpresa(input.empresaId, input.sessaoId);
        if (item === undefined) throw errors.NAO_ENCONTRADO();
        if (item.sessao.gravacaoId === input.arquivoId) return item.sessao;
        const sessao = { ...item.sessao, gravacaoId: input.arquivoId };
        item.sessao = sessao;
        const {
          id: sessaoId,
          eventoId,
          jornadaId,
          cursoId,
          aulaId,
          titulo,
        } = sessao;
        registrarFato(input.empresaId, new Date(), {
          tipo: "gravacao.anexada",
          payload: {
            sessaoId,
            eventoId,
            jornadaId,
            cursoId,
            aulaId,
            titulo,
            arquivoId: input.arquivoId,
          },
        });
        return sessao;
      },
    ),
  };
  return router;
};
