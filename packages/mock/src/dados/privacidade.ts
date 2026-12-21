import {
  empresaIdSchema,
  pedidoTitularIdSchema,
  registroAuditoriaIdSchema,
  usuarioIdSchema,
  type CategoriaDadoPessoal,
  type EmpresaId,
  type PedidoTitular,
  type RegistroAuditoria,
} from "@mind/contrato";

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");
const alunoLumen = usuarioIdSchema.parse("usuario-ana.lima");
const alunoPonte = usuarioIdSchema.parse("usuario-paula.mendes");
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

/*
 * Fila e trilha de auditoria de demonstração, com datas relativas ao momento
 * em que o mock sobe (como as contas): sempre há pedidos vencidos, perto de
 * vencer e com folga, e registros recentes. Tudo fictício, só do mock.
 */

const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;

const antes = (partida: Date, dias: number, horas = 0) =>
  new Date(partida.getTime() - dias * DIA_MS - horas * HORA_MS);

/** O prazo padrão de 15 dias corridos, como `prazosTitularPadrao`. */
const prazoDe = (criadoEm: Date) =>
  new Date(criadoEm.getTime() + 15 * DIA_MS).toISOString();

const aberto = (
  id: string,
  empresaId: PedidoTitular["empresaId"],
  usuario: string,
  tipo: PedidoTitular["tipo"],
  criadoEm: Date,
): PedidoTitular => ({
  id: pedidoTitularIdSchema.parse(id),
  empresaId,
  usuarioId: usuarioIdSchema.parse(usuario),
  tipo,
  estado: "aberto",
  criadoEm: criadoEm.toISOString(),
  prazoEm: prazoDe(criadoEm),
  atendidoEm: null,
  atendidoPor: null,
});

const atendido = (
  id: string,
  empresaId: PedidoTitular["empresaId"],
  usuario: string,
  tipo: Exclude<PedidoTitular["tipo"], "exclusao">,
  criadoEm: Date,
  atendidoEm: Date,
): PedidoTitular => ({
  id: pedidoTitularIdSchema.parse(id),
  empresaId,
  usuarioId: usuarioIdSchema.parse(usuario),
  tipo,
  estado: "atendido",
  criadoEm: criadoEm.toISOString(),
  prazoEm: prazoDe(criadoEm),
  atendidoEm: atendidoEm.toISOString(),
  atendidoPor: plataforma,
});

/** Exclusão atendida: o recibo fica anônimo, sem titular nem quem atendeu. */
const exclusaoAtendida = (
  id: string,
  empresaId: PedidoTitular["empresaId"],
  criadoEm: Date,
  atendidoEm: Date,
): PedidoTitular => ({
  id: pedidoTitularIdSchema.parse(id),
  empresaId,
  usuarioId: null,
  tipo: "exclusao",
  estado: "atendido",
  criadoEm: criadoEm.toISOString(),
  prazoEm: prazoDe(criadoEm),
  atendidoEm: atendidoEm.toISOString(),
  atendidoPor: null,
});

export const criarPedidosDemoSegurancaRelativos = (
  partida: Date,
): readonly PedidoTitular[] => [
  aberto(
    "pedido-demo-lumen-exclusao-vencido",
    lumen,
    "usuario-bruno.moraes",
    "exclusao",
    antes(partida, 17, 3),
  ),
  aberto(
    "pedido-demo-lumen-correcao-amanha",
    lumen,
    "usuario-carla.souza",
    "correcao",
    antes(partida, 14, 2),
  ),
  aberto(
    "pedido-demo-lumen-explicacao-dois-dias",
    lumen,
    "usuario-daniel.rocha",
    "explicacao",
    antes(partida, 13, 5),
  ),
  aberto(
    "pedido-demo-lumen-copia-recente",
    lumen,
    "usuario-elisa.martins",
    "copia",
    antes(partida, 3, 1),
  ),
  exclusaoAtendida(
    "pedido-demo-lumen-exclusao-atendida",
    lumen,
    antes(partida, 25),
    antes(partida, 20, 4),
  ),
  atendido(
    "pedido-demo-lumen-explicacao-atendida",
    lumen,
    "usuario-fabio.alves",
    "explicacao",
    antes(partida, 30),
    antes(partida, 22, 6),
  ),
  atendido(
    "pedido-demo-lumen-copia-atendida",
    lumen,
    "usuario-gabriela.costa",
    "copia",
    antes(partida, 9, 2),
    antes(partida, 2, 5),
  ),
  aberto(
    "pedido-demo-ponte-copia-vencido",
    ponte,
    "usuario-rafael.lopes",
    "copia",
    antes(partida, 16, 4),
  ),
  aberto(
    "pedido-demo-ponte-exclusao-amanha",
    ponte,
    "usuario-sabrina.mota",
    "exclusao",
    antes(partida, 14, 1),
  ),
  aberto(
    "pedido-demo-ponte-correcao-tres-dias",
    ponte,
    "usuario-tiago.faria",
    "correcao",
    antes(partida, 12, 3),
  ),
  aberto(
    "pedido-demo-ponte-copia-recente",
    ponte,
    "usuario-ursula.campos",
    "copia",
    antes(partida, 1, 2),
  ),
  atendido(
    "pedido-demo-ponte-correcao-atendida",
    ponte,
    "usuario-victor.brito",
    "correcao",
    antes(partida, 20),
    antes(partida, 8, 3),
  ),
  exclusaoAtendida(
    "pedido-demo-ponte-exclusao-atendida",
    ponte,
    antes(partida, 40),
    antes(partida, 31, 2),
  ),
  atendido(
    "pedido-demo-ponte-explicacao-atendida",
    ponte,
    "usuario-wanda.cardoso",
    "explicacao",
    antes(partida, 6, 4),
    antes(partida, 1, 3),
  ),
  atendido(
    "pedido-demo-ponte-copia-atendida",
    ponte,
    "usuario-xavier.santos",
    "copia",
    antes(partida, 28),
    antes(partida, 19, 2),
  ),
];

const registro = (
  id: string,
  empresaId: RegistroAuditoria["empresaId"],
  usuario: string | null,
  acao: RegistroAuditoria["acao"],
  recurso: string,
  origem: RegistroAuditoria["origem"],
  ocorridoEm: Date,
): RegistroAuditoria => ({
  id: registroAuditoriaIdSchema.parse(id),
  empresaId,
  usuarioId: usuario === null ? null : usuarioIdSchema.parse(usuario),
  acao,
  recurso,
  origem,
  ocorridoEm: ocorridoEm.toISOString(),
});

export const criarAuditoriaDemoSegurancaRelativa = (
  partida: Date,
): readonly RegistroAuditoria[] => [
  registro(
    "auditoria-demo-lumen-progresso-aluno",
    lumen,
    "usuario-admin-lumen",
    "leitura_sensivel",
    "progresso.doAluno",
    "evento_dominio",
    antes(partida, 0, 2),
  ),
  registro(
    "auditoria-demo-lumen-negacao-bem-estar",
    lumen,
    "usuario-marina",
    "acesso_negado",
    "bemEstar.agregados",
    "evento_dominio",
    antes(partida, 0, 5),
  ),
  registro(
    "auditoria-demo-lumen-membros",
    lumen,
    "usuario-admin-lumen",
    "leitura_sensivel",
    "identidade.membrosDaEmpresa",
    "evento_dominio",
    antes(partida, 1, 1),
  ),
  registro(
    "auditoria-demo-lumen-negacao-chave-api",
    lumen,
    null,
    "acesso_negado",
    "integracoes.entregas",
    "evento_chave_api",
    antes(partida, 1, 7),
  ),
  registro(
    "auditoria-demo-lumen-pedidos",
    lumen,
    "usuario-equipe-plataforma",
    "leitura_sensivel",
    "privacidade.listarPedidosTitular",
    "rota_privacidade",
    antes(partida, 2, 3),
  ),
  registro(
    "auditoria-demo-lumen-negacao-auditoria",
    lumen,
    "usuario-admin-lumen",
    "acesso_negado",
    "privacidade.lerAuditoria",
    "rota_privacidade",
    antes(partida, 3, 2),
  ),
  registro(
    "auditoria-demo-lumen-bem-estar-agregado",
    lumen,
    "usuario-admin-lumen",
    "leitura_sensivel",
    "bemEstar.agregados",
    "evento_dominio",
    antes(partida, 4, 6),
  ),
  registro(
    "auditoria-demo-lumen-negacao-pacote",
    lumen,
    null,
    "acesso_negado",
    "empresas.pacoteVigentePorFato",
    "servico",
    antes(partida, 5, 1),
  ),
  registro(
    "auditoria-demo-lumen-proveniencia",
    lumen,
    "usuario-marina",
    "leitura_sensivel",
    "recomendacao.proveniencia",
    "evento_dominio",
    antes(partida, 6, 4),
  ),
  registro(
    "auditoria-demo-lumen-remocao-falha",
    lumen,
    "usuario-equipe-plataforma",
    "falha_remocao",
    "privacidade.remocao.falha",
    "rota_privacidade",
    antes(partida, 8, 2),
  ),
  registro(
    "auditoria-demo-ponte-progresso-aluno",
    ponte,
    "usuario-admin-ponte",
    "leitura_sensivel",
    "progresso.doAluno",
    "evento_dominio",
    antes(partida, 0, 3),
  ),
  registro(
    "auditoria-demo-ponte-negacao-progresso",
    ponte,
    "usuario-rafael",
    "acesso_negado",
    "progresso.doAluno",
    "evento_dominio",
    antes(partida, 0, 9),
  ),
  registro(
    "auditoria-demo-ponte-negacao-chave-api",
    ponte,
    null,
    "acesso_negado",
    "integracoes.destinos.rotacionarSegredo",
    "evento_chave_api",
    antes(partida, 1, 4),
  ),
  registro(
    "auditoria-demo-ponte-membros",
    ponte,
    "usuario-admin-ponte",
    "leitura_sensivel",
    "identidade.membrosDaEmpresa",
    "evento_dominio",
    antes(partida, 2, 2),
  ),
  registro(
    "auditoria-demo-ponte-negacao-pedidos",
    ponte,
    "usuario-admin-ponte",
    "acesso_negado",
    "privacidade.listarPedidosTitular",
    "rota_privacidade",
    antes(partida, 2, 8),
  ),
  registro(
    "auditoria-demo-ponte-bem-estar",
    ponte,
    "usuario-admin-ponte",
    "leitura_sensivel",
    "bemEstar.agregados",
    "evento_dominio",
    antes(partida, 3, 5),
  ),
  registro(
    "auditoria-demo-ponte-negacao-vinculo",
    ponte,
    null,
    "acesso_negado",
    "identidade.vinculoPorFato",
    "servico",
    antes(partida, 4, 1),
  ),
  registro(
    "auditoria-demo-ponte-minha-evolucao",
    ponte,
    "usuario-rafael",
    "leitura_sensivel",
    "bemEstar.minhaEvolucao",
    "evento_dominio",
    antes(partida, 5, 3),
  ),
  registro(
    "auditoria-demo-ponte-negacao-auditoria",
    ponte,
    "usuario-rafael",
    "acesso_negado",
    "privacidade.lerAuditoria",
    "rota_privacidade",
    antes(partida, 7, 2),
  ),
  registro(
    "auditoria-demo-ponte-meus-pedidos",
    ponte,
    "usuario-rafael",
    "leitura_sensivel",
    "privacidade.meusPedidos",
    "rota_privacidade",
    antes(partida, 9, 6),
  ),
  registro(
    "auditoria-demo-ponte-negacao-cargos",
    ponte,
    null,
    "acesso_negado",
    "recomendacao.cargosAdministrativos",
    "servico",
    antes(partida, 11),
  ),
];

/**
 * Base fictícia de mascaramentos por empresa, como se o filtro já tivesse
 * protegido dados antes de o mock subir. O mock soma a isso o que ele mesmo
 * mascarar na sessão. Só contagens: o dado original nunca existe aqui.
 */
export const contagensMascaramentoDemo: readonly {
  readonly empresaId: EmpresaId;
  readonly categoria: CategoriaDadoPessoal;
  readonly quantidade: number;
}[] = [
  { empresaId: lumen, categoria: "nome", quantidade: 184 },
  { empresaId: lumen, categoria: "email", quantidade: 96 },
  { empresaId: lumen, categoria: "telefone", quantidade: 61 },
  { empresaId: lumen, categoria: "cpf", quantidade: 37 },
  { empresaId: lumen, categoria: "relato_saude", quantidade: 29 },
  { empresaId: lumen, categoria: "endereco", quantidade: 18 },
  { empresaId: lumen, categoria: "chaves_segredos", quantidade: 7 },
  { empresaId: lumen, categoria: "cnpj", quantidade: 4 },
  { empresaId: ponte, categoria: "nome", quantidade: 122 },
  { empresaId: ponte, categoria: "telefone", quantidade: 74 },
  { empresaId: ponte, categoria: "email", quantidade: 58 },
  { empresaId: ponte, categoria: "cpf", quantidade: 49 },
  { empresaId: ponte, categoria: "cnpj", quantidade: 21 },
  { empresaId: ponte, categoria: "endereco", quantidade: 15 },
  { empresaId: ponte, categoria: "relato_saude", quantidade: 11 },
];
