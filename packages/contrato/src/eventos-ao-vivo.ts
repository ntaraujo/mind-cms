import { arquivoMidiaIdSchema } from "./midia";
import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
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
const criarSessaoDados = z.discriminatedUnion("modalidade", [
  z.strictObject({
    ...dadosSessao,
    modalidade: z.literal("online"),
    sala: z.null(),
    link: linkVideo,
  }),
  z.strictObject({
    ...dadosSessao,
    modalidade: z.literal("presencial"),
    sala,
    link: z.null(),
  }),
  z.strictObject({
    ...dadosSessao,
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
  });
export type CriarEventoAoVivo = z.infer<typeof criarEventoAoVivoSchema>;
export const eventoAoVivoDetalheSchema = eventoAoVivoResumoSchema.extend({
  sessoes: z.array(sessaoAoVivoSchema),
});

export const codigoQrSchema = z.uuid();
export type CodigoQr = z.infer<typeof codigoQrSchema>;
const porEvento = z.strictObject({ eventoId: eventoAoVivoIdSchema });
const porSessao = z.strictObject({ sessaoId: sessaoIdSchema });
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
  arquivoId: arquivoMidiaIdSchema,
});
export type AnexarGravacao = z.infer<typeof anexarGravacaoSchema>;

export const qrSalaSchema = z.strictObject({
  sessaoId: sessaoIdSchema,
  codigoQr: codigoQrSchema,
  expiraEm: instante,
});
export type QrSala = z.infer<typeof qrSalaSchema>;

export const eventosAoVivoContrato = {
  agenda: rotaAutenticada((r) =>
    r
      .route({ method: "GET", path: "/eventos" })
      .input(z.strictObject({}))
      .output(z.array(eventoAoVivoResumoSchema)),
  ),
  daEmpresa: rotaAutenticada((r) =>
    r
      .route({ method: "GET", path: "/eventos/empresa" })
      .input(z.strictObject({}))
      .output(z.array(eventoAoVivoResumoSchema).readonly()),
  ),
  detalhe: rotaAutenticada((r) =>
    r
      .route({ method: "GET", path: "/eventos/detalhe" })
      .input(porEvento)
      .output(eventoAoVivoDetalheSchema),
  ),
  criarEvento: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos" })
      .input(criarEventoAoVivoSchema)
      .output(eventoAoVivoResumoSchema),
  ),
  criarSessao: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/sessoes" })
      .input(criarSessaoAoVivoSchema)
      .output(sessaoAoVivoSchema),
  ),
  inscrever: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/inscricoes" })
      .input(porEvento)
      .output(ingressoAoVivoSchema),
  ),
  ingresso: rotaAutenticada((r) =>
    r
      .route({ method: "GET", path: "/eventos/ingresso" })
      .input(porEvento)
      .output(ingressoAoVivoSchema),
  ),
  credenciar: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/credenciamento" })
      .input(porEvento.extend({ codigoQr: codigoQrSchema }))
      .output(ingressoAoVivoSchema),
  ),
  qrSala: rotaAutenticada((r) =>
    r
      .route({ method: "GET", path: "/eventos/sessoes/qr" })
      .input(porSessao)
      .output(qrSalaSchema),
  ),
  registrarPresencaQr: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/sessoes/presencas" })
      .input(porSessao.extend({ codigoQr: codigoQrSchema }))
      .output(presencaAoVivoSchema),
  ),
  abrirLink: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/sessoes/link" })
      .input(porSessao)
      .output(
        z.strictObject({ link: linkVideo, presenca: presencaAoVivoSchema }),
      ),
  ),
  webhookVideo: rotaChaveApi((r) =>
    r
      .route({ method: "POST", path: "/eventos/sessoes/webhook-video" })
      .input(webhookVideoSchema)
      .output(presencaAoVivoSchema),
  ),
  anexarGravacao: rotaAutenticada((r) =>
    r
      .route({ method: "POST", path: "/eventos/sessoes/gravacao" })
      .input(anexarGravacaoSchema)
      .output(sessaoAoVivoSchema),
  ),
};
