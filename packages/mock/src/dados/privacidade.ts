import {
  empresaIdSchema,
  pedidoTitularIdSchema,
  registroAuditoriaIdSchema,
  usuarioIdSchema,
  type PedidoTitular,
  type RegistroAuditoria,
} from "@mind/contrato";

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");
const alunoLumen = usuarioIdSchema.parse("empresa-lumen-aluno-01");
const alunoPonte = usuarioIdSchema.parse("empresa-ponte-aluno-01");
const plataforma = usuarioIdSchema.parse("usuario-equipe-plataforma");

/** Dados fictícios do mock, separados dos registros produzidos pela aplicação. */
export const pedidosDemoSeguranca: readonly PedidoTitular[] = [
  {
    id: pedidoTitularIdSchema.parse("pedido-demo-lumen-copia"),
    empresaId: lumen,
    usuarioId: alunoLumen,
    tipo: "copia",
    estado: "aberto",
    criadoEm: "2026-12-11T14:00:00.000Z",
    prazoEm: "2026-12-26T14:00:00.000Z",
    atendidoEm: null,
    atendidoPor: null,
  },
  {
    id: pedidoTitularIdSchema.parse("pedido-demo-lumen-correcao"),
    empresaId: lumen,
    usuarioId: alunoLumen,
    tipo: "correcao",
    estado: "atendido",
    criadoEm: "2026-12-08T14:00:00.000Z",
    prazoEm: "2026-12-23T14:00:00.000Z",
    atendidoEm: "2026-12-15T14:00:00.000Z",
    atendidoPor: plataforma,
  },
  {
    id: pedidoTitularIdSchema.parse("pedido-demo-ponte-explicacao"),
    empresaId: ponte,
    usuarioId: alunoPonte,
    tipo: "explicacao",
    estado: "aberto",
    criadoEm: "2026-12-13T14:00:00.000Z",
    prazoEm: "2026-12-28T14:00:00.000Z",
    atendidoEm: null,
    atendidoPor: null,
  },
];

export const auditoriaDemoSeguranca: readonly RegistroAuditoria[] = [
  {
    id: registroAuditoriaIdSchema.parse("auditoria-demo-lumen-negacao"),
    empresaId: lumen,
    usuarioId: alunoLumen,
    acao: "acesso_negado",
    recurso: "privacidade.lerAuditoria",
    origem: "rota_privacidade",
    ocorridoEm: "2026-12-11T14:05:00.000Z",
  },
  {
    id: registroAuditoriaIdSchema.parse("auditoria-demo-lumen-leitura"),
    empresaId: lumen,
    usuarioId: plataforma,
    acao: "leitura_sensivel",
    recurso: "privacidade.listarPedidosTitular",
    origem: "rota_privacidade",
    ocorridoEm: "2026-12-15T14:00:00.000Z",
  },
  {
    id: registroAuditoriaIdSchema.parse("auditoria-demo-ponte-negacao"),
    empresaId: ponte,
    usuarioId: alunoPonte,
    acao: "acesso_negado",
    recurso: "identidade.membrosDaEmpresa",
    origem: "evento_dominio",
    ocorridoEm: "2026-12-13T14:00:00.000Z",
  },
];
