import { arquivoMidiaIdSchema } from "./midia";
import { z } from "zod";

import { paginaEntradaSchema, paginaSchema } from "./paginacao";
import type { PacoteContratado } from "./empresas";

import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  sessaoIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada, rotaChaveApi } from "./rota";

export const modalidadeEventoSchema = z.enum([
  "online",
  "presencial",
  "hibrido",
]);
export type ModalidadeEvento = z.infer<typeof modalidadeEventoSchema>;

/**
 * O que outras telas mostram de um evento ao vivo: o cartão do Início, o
 * selo de live ligada no curso. Agenda, inscrição e ingresso são da #21.
 */
export const eventoAoVivoResumoSchema = z.strictObject({
  id: eventoAoVivoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  inicio: z.iso.datetime(),
  duracaoMinutos: z.int().positive(),
  modalidade: modalidadeEventoSchema,
  local: z.string().min(1),
});
export type EventoAoVivoResumo = z.infer<typeof eventoAoVivoResumoSchema>;

const titulo = z.string().min(1);
const instante = z.iso.datetime();
const linkVideo = z.url({ protocol: /^https?$/ });
const sala = z.string().min(1);
const janela = { inicio: instante, fim: instante };
const dadosSessao = {
  eventoId: eventoAoVivoIdSchema,
  titulo,
  ...janela,
  jornadaId: jornadaIdSchema,
  cursoId: cursoIdSchema,
  aulaId: aulaIdSchema,
};
const alvoCriarSessao = { ...dadosSessao, empresaId: empresaIdSchema };
const criarSessaoDados = z.discriminatedUnion("modalidade", [
  z.strictObject({
    ...alvoCriarSessao,
    modalidade: z.literal("online"),
    sala: z.null(),
    link: linkVideo,
  }),
  z.strictObject({
    ...alvoCriarSessao,
    modalidade: z.literal("presencial"),
    sala,
    link: z.null(),
  }),
  z.strictObject({
    ...alvoCriarSessao,
    modalidade: z.literal("hibrido"),
    sala,
    link: linkVideo,
  }),
]);
export const criarSessaoAoVivoSchema = criarSessaoDados.refine(
  ({ inicio, fim }) => Date.parse(fim) > Date.parse(inicio),
  { message: "A sessão deve terminar depois de começar", path: ["fim"] },
);
export type CriarSessaoAoVivo = z.infer<typeof criarSessaoAoVivoSchema>;

const dadosSessaoPublica = {
  ...dadosSessao,
  id: sessaoIdSchema,
  modalidade: modalidadeEventoSchema,
  sala: sala.nullable(),
};
export const sessaoAoVivoSchema = z.strictObject({
  ...dadosSessaoPublica,
  gravacaoId: arquivoMidiaIdSchema.nullable(),
});
export type SessaoAoVivo = z.infer<typeof sessaoAoVivoSchema>;

export const criarEventoAoVivoSchema = eventoAoVivoResumoSchema
  .omit({
    id: true,
  })
  .extend({
    duracaoMinutos: z.int32().positive(),
    empresaId: empresaIdSchema,
  });
export type CriarEventoAoVivo = z.infer<typeof criarEventoAoVivoSchema>;
export const eventoAoVivoDetalheSchema = eventoAoVivoResumoSchema.extend({
  sessoes: z.array(sessaoAoVivoSchema),
});

export const codigoQrSchema = z.uuid();
export type CodigoQr = z.infer<typeof codigoQrSchema>;
const porEvento = z.strictObject({ eventoId: eventoAoVivoIdSchema });
const porSessao = z.strictObject({ sessaoId: sessaoIdSchema });
const agendaAoVivoEntrada = z.union([
  z.strictObject({}),
  z.strictObject({ empresaId: empresaIdSchema }),
]);
const qrSalaEntrada = z.union([
  porSessao,
  porSessao.extend({ empresaId: empresaIdSchema }),
]);
export const ingressoAoVivoSchema = porEvento.extend({
  codigoQr: codigoQrSchema,
  confirmadoEm: instante,
  credenciadoEm: instante.nullable(),
});
export type IngressoAoVivo = z.infer<typeof ingressoAoVivoSchema>;

export const inscricaoConfirmadaPayloadSchema = porEvento.extend({
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
});
export const presencaRegistradaPayloadSchema =
  inscricaoConfirmadaPayloadSchema.extend({
    aulaId: aulaIdSchema,
    cursoId: cursoIdSchema,
  });
export const eventoAgendadoPayloadSchema = eventoAoVivoResumoSchema;
export const gravacaoAnexadaPayloadSchema = porSessao.extend({
  eventoId: eventoAoVivoIdSchema,
  jornadaId: jornadaIdSchema,
  cursoId: cursoIdSchema,
  aulaId: aulaIdSchema,
  titulo,
  arquivoId: arquivoMidiaIdSchema,
});
export type GravacaoAnexadaPayload = z.infer<
  typeof gravacaoAnexadaPayloadSchema
>;

export const origemPresencaSchema = z.enum(["qr_sala", "link", "webhook"]);
export type OrigemPresenca = z.infer<typeof origemPresencaSchema>;
const duracaoSegundos = z.int32().nonnegative();
export const presencaAoVivoSchema = porSessao.extend({
  registradaEm: instante,
  origem: origemPresencaSchema,
  duracaoSegundos: duracaoSegundos.nullable(),
});
export type PresencaAoVivo = z.infer<typeof presencaAoVivoSchema>;
export const escopoPresencaVideo = "eventos:presenca";

export const webhookVideoSchema = porSessao.extend({
  usuarioId: usuarioIdSchema,
  entradaEm: instante,
  duracaoSegundos,
});
export type WebhookVideo = z.infer<typeof webhookVideoSchema>;
export const anexarGravacaoSchema = porSessao.extend({
  empresaId: empresaIdSchema,
  arquivoId: arquivoMidiaIdSchema,
});
export type AnexarGravacao = z.infer<typeof anexarGravacaoSchema>;

export const qrSalaSchema = z.strictObject({
  sessaoId: sessaoIdSchema,
  codigoQr: codigoQrSchema,
  expiraEm: instante,
});
export type QrSala = z.infer<typeof qrSalaSchema>;

const minutoMs = 60_000;

export const eventoEncerrado = (
  {
    inicio,
    duracaoMinutos,
  }: Pick<EventoAoVivoResumo, "inicio" | "duracaoMinutos">,
  agoraMs: number,
) => agoraMs >= Date.parse(inicio) + duracaoMinutos * minutoMs;

/** Projeta um encontro por curso apenas a partir das sessões autorizadas de Eventos. */
export const encontrosDosCursos = (
  agenda: readonly (EventoAoVivoResumo & {
    readonly sessoes: readonly Pick<SessaoAoVivo, "cursoId" | "fim">[];
  })[],
  agoraMs: number,
) => {
  const encontros = new Map<SessaoAoVivo["cursoId"], EventoAoVivoResumo>();
  const ordenar = (a: EventoAoVivoResumo, b: EventoAoVivoResumo) =>
    Date.parse(a.inicio) - Date.parse(b.inicio) || a.id.localeCompare(b.id);
  for (const { sessoes, ...evento } of agenda) {
    if (eventoEncerrado(evento, agoraMs)) continue;
    for (const sessao of sessoes) {
      if (Date.parse(sessao.fim) <= agoraMs) continue;
      const atual = encontros.get(sessao.cursoId);
      if (atual === undefined || ordenar(evento, atual) < 0)
        encontros.set(sessao.cursoId, evento);
    }
  }
  return encontros;
};

export const linkEmHorario = (
  { inicio, fim }: Pick<SessaoAoVivo, "inicio" | "fim">,
  agoraMs: number,
) => agoraMs >= Date.parse(inicio) - 15 * minutoMs && agoraMs < Date.parse(fim);

export const sessaoNoPacote = (
  pacote: PacoteContratado,
  sessao: Pick<SessaoAoVivo, "jornadaId" | "cursoId">,
) =>
  pacote.jornadas.includes(sessao.jornadaId) ||
  pacote.cursos.includes(sessao.cursoId);

export const eventoNoPacote = (
  pacote: PacoteContratado,
  evento: Pick<EventoAoVivoResumo, "jornadaId">,
  sessoes: ReadonlyArray<Pick<SessaoAoVivo, "jornadaId" | "cursoId">>,
) =>
  pacote.jornadas.includes(evento.jornadaId) ||
  sessoes.some((sessao) => sessaoNoPacote(pacote, sessao));

export const errosCoordenacaoQr = {
  QR_PRAZO_EXCEDIDO: {
    status: 504,
    message: "O coordenador do QR não respondeu a tempo",
  },
  QR_INDISPONIVEL: {
    status: 503,
    message: "Não foi possível coordenar o QR da sala",
  },
} as const;

export const eventosAoVivoContrato = {
  /** Os encontros que ainda não terminaram, do mais próximo ao mais distante. */
  agenda: rotaAutenticada(
    {
      recurso: "eventosAoVivo.agenda",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos" })
        .input(agendaAoVivoEntrada)
        .output(z.array(eventoAoVivoResumoSchema)),
  ),
  /**
   * A mesma agenda de `agenda({})`, com cada encontro como o `detalhe` o
   * mostra a quem lê: as telas que projetam o encontro de cada curso leem
   * tudo num pedido só.
   */
  agendaDetalhada: rotaAutenticada(
    {
      recurso: "eventosAoVivo.agendaDetalhada",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/agenda-detalhada" })
        .input(z.strictObject({}))
        .output(z.array(eventoAoVivoDetalheSchema)),
  ),
  /** Os encontros que já terminaram, do mais recente para o mais antigo. */
  encerrados: rotaAutenticada(
    {
      recurso: "eventosAoVivo.encerrados",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/encerrados" })
        .input(paginaEntradaSchema)
        .output(paginaSchema(eventoAoVivoResumoSchema)),
  ),
  daEmpresa: rotaAutenticada(
    {
      recurso: "eventosAoVivo.daEmpresa",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/empresa" })
        .input(z.strictObject({}))
        .output(z.array(eventoAoVivoResumoSchema).readonly()),
  ),
  detalhe: rotaAutenticada(
    {
      recurso: "eventosAoVivo.detalhe",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/detalhe" })
        .input(
          z.union([
            porEvento,
            porEvento.extend({ empresaId: empresaIdSchema }),
          ]),
        )
        .output(eventoAoVivoDetalheSchema),
  ),
  criarEvento: rotaAutenticada(
    {
      recurso: "eventosAoVivo.criarEvento",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos" })
        .input(criarEventoAoVivoSchema)
        .output(eventoAoVivoResumoSchema),
  ),
  criarSessao: rotaAutenticada(
    {
      recurso: "eventosAoVivo.criarSessao",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/sessoes" })
        .input(criarSessaoAoVivoSchema)
        .output(sessaoAoVivoSchema),
  ),
  /**
   * A inscrição é única por empresa, evento e titular. A repetição devolve o
   * ingresso existente, inclusive após o encerramento, com credenciamento
   * atual. Papel de aluno e visibilidade pelo pacote vigente continuam
   * necessários; uma inscrição nova após o encerramento retorna conflito.
   */
  inscrever: rotaAutenticada(
    {
      recurso: "eventosAoVivo.inscrever",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/inscricoes" })
        .input(porEvento)
        .output(ingressoAoVivoSchema),
  ),
  ingresso: rotaAutenticada(
    {
      recurso: "eventosAoVivo.ingresso",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/ingresso" })
        .input(porEvento)
        .output(ingressoAoVivoSchema),
  ),
  credenciar: rotaAutenticada(
    {
      recurso: "eventosAoVivo.credenciar",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/credenciamento" })
        .input(
          porEvento.extend({
            empresaId: empresaIdSchema,
            codigoQr: codigoQrSchema,
          }),
        )
        .output(ingressoAoVivoSchema),
  ),
  qrSala: rotaAutenticada(
    {
      recurso: "eventosAoVivo.qrSala",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "GET", path: "/eventos/sessoes/qr" })
        .errors(errosCoordenacaoQr)
        .input(qrSalaEntrada)
        .output(qrSalaSchema),
  ),
  registrarPresencaQr: rotaAutenticada(
    {
      recurso: "eventosAoVivo.registrarPresencaQr",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/sessoes/presencas" })
        .errors(errosCoordenacaoQr)
        .input(porSessao.extend({ codigoQr: codigoQrSchema }))
        .output(presencaAoVivoSchema),
  ),
  abrirLink: rotaAutenticada(
    {
      recurso: "eventosAoVivo.abrirLink",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/sessoes/link" })
        .input(porSessao)
        .output(
          z.strictObject({ link: linkVideo, presenca: presencaAoVivoSchema }),
        ),
  ),
  webhookVideo: rotaChaveApi(
    {
      recurso: "eventosAoVivo.webhookVideo",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/sessoes/webhook-video" })
        .input(webhookVideoSchema)
        .output(presencaAoVivoSchema),
  ),
  anexarGravacao: rotaAutenticada(
    {
      recurso: "eventosAoVivo.anexarGravacao",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .route({ method: "POST", path: "/eventos/sessoes/gravacao" })
        .input(anexarGravacaoSchema)
        .output(sessaoAoVivoSchema),
  ),
};
