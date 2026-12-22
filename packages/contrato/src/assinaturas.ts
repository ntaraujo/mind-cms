import type { EventoDominio } from "./eventos";
import type { UsuarioId } from "./ids";

type Tipo = EventoDominio["tipo"];
type Modulo =
  | "privacidade"
  | "metricas"
  | "integracoes"
  | "tutor"
  | "progresso"
  | "recomendacao"
  | "notificacoes"
  | "bemEstar"
  | "conteudo"
  | "eventosAoVivo";

const assinatura = <
  const E extends "individual" | "empresa" | "alvo",
  const W extends readonly Modulo[],
  const S extends readonly Modulo[],
  const A extends readonly Modulo[],
  const P extends readonly `${"worker" | "mock" | "ambos"}:${Modulo}`[],
>(
  escopo: E,
  worker: W,
  sincronas: S,
  assincronas: A,
  pendentes: P,
) =>
  Object.freeze({
    escopo,
    worker: Object.freeze(worker),
    sincronas: Object.freeze(sincronas),
    assincronas: Object.freeze(assincronas),
    pendentes: Object.freeze(pendentes),
  });

export const assinaturasEventos = Object.freeze({
  "usuario.criado": assinatura("individual", [], ["progresso"], [], []),
  "configuracao.alterada": Object.freeze({
    ...assinatura("alvo", ["recomendacao"], [], ["recomendacao"], []),
    coletivo: assinatura("alvo", [], [], [], ["ambos:recomendacao"]),
    outraChave: assinatura("alvo", [], [], [], []),
  }),
  "titular.pedido_criado": assinatura("individual", [], [], [], []),
  "titular.pedido_atendido": assinatura("individual", [], [], [], []),
  "usuario.removido": assinatura(
    "individual",
    ["privacidade", "recomendacao", "bemEstar"],
    ["privacidade", "recomendacao", "bemEstar"],
    [],
    [],
  ),
  "privacidade.exclusao_solicitada": assinatura(
    "individual",
    [
      "progresso",
      "recomendacao",
      "eventosAoVivo",
      "tutor",
      "bemEstar",
      "notificacoes",
    ],
    [
      "progresso",
      "recomendacao",
      "eventosAoVivo",
      "tutor",
      "bemEstar",
      "notificacoes",
    ],
    [],
    [],
  ),
  "privacidade.marcador_expurgo_agendado": assinatura(
    "individual",
    [],
    [],
    [],
    [],
  ),
  "auditoria.registro_solicitado": assinatura(
    "empresa",
    ["privacidade"],
    ["privacidade"],
    [],
    [],
  ),
  "aula.publicada": assinatura(
    "empresa",
    ["tutor", "integracoes"],
    [],
    ["tutor"],
    [],
  ),
  "curso.publicado": assinatura("empresa", [], [], [], []),
  "matricula.criada": assinatura(
    "individual",
    ["metricas", "recomendacao", "integracoes"],
    [],
    ["recomendacao"],
    [],
  ),
  "aula.iniciada": assinatura(
    "individual",
    ["metricas", "integracoes"],
    [],
    [],
    [],
  ),
  "aula.concluida": assinatura(
    "individual",
    ["metricas", "recomendacao", "notificacoes", "integracoes"],
    [],
    ["recomendacao", "notificacoes"],
    [],
  ),
  "curso.concluido": assinatura(
    "individual",
    ["metricas", "recomendacao"],
    [],
    ["recomendacao"],
    [],
  ),
  "trilha.concluida": assinatura(
    "individual",
    ["recomendacao", "integracoes"],
    [],
    ["recomendacao", "bemEstar"],
    ["worker:bemEstar"],
  ),
  "reflexao.enviada": assinatura(
    "individual",
    ["integracoes"],
    [],
    [],
    ["ambos:bemEstar"],
  ),
  "certificado.emitido": assinatura("individual", [], [], [], []),
  "presenca.registrada": assinatura(
    "individual",
    ["progresso", "metricas", "integracoes"],
    [],
    ["progresso"],
    [],
  ),
  "inscricao.confirmada": assinatura(
    "individual",
    ["metricas", "notificacoes"],
    [],
    ["notificacoes"],
    [],
  ),
  "evento.agendado": assinatura(
    "empresa",
    [],
    [],
    ["notificacoes"],
    ["ambos:recomendacao", "worker:notificacoes"],
  ),
  "gravacao.anexada": assinatura("empresa", [], [], [], ["ambos:conteudo"]),
  "documento_apoio.publicado": assinatura(
    "empresa",
    ["tutor"],
    [],
    ["tutor"],
    [],
  ),
  "tutor.respondido": assinatura("individual", ["metricas"], [], [], []),
  "checkin.respondido": assinatura("individual", ["integracoes"], [], [], []),
  "sinal.recebido": assinatura(
    "individual",
    ["recomendacao"],
    [],
    ["recomendacao"],
    [],
  ),
  "prioridade.definida": assinatura(
    "individual",
    ["notificacoes"],
    [],
    ["notificacoes"],
    [],
  ),
  "notificacao.enviada": assinatura("individual", [], [], [], []),
  "empresa.criada": assinatura("empresa", [], [], [], []),
  "pacote.alterado": assinatura("empresa", [], [], [], []),
  "midia.enviada": assinatura("empresa", [], [], [], []),
} satisfies {
  [T in Tipo]: ReturnType<typeof assinatura> & {
    escopo: T extends "configuracao.alterada"
      ? "alvo"
      : "empresa" | "individual";
  };
});

type Catalogo = typeof assinaturasEventos;
type Canal = "worker" | "sincronas" | "assincronas";
export type ConsumidorDoCanal<C extends Canal> = Catalogo[Tipo][C][number];
export type ConsumidorRecebimento = ConsumidorDoCanal<"worker">;
export type TopicosDoConsumidor<
  C extends Canal,
  N extends ConsumidorDoCanal<C>,
> = {
  [T in Tipo]: N extends Catalogo[T][C][number] ? T : never;
}[Tipo];

export type EventoPorTopico = {
  [T in Tipo]: Extract<EventoDominio, { tipo: T }>;
};
type Alteracao = EventoPorTopico["configuracao.alterada"];
type AtribuicaoNominal = Exclude<Alteracao, { empresa: null }> & {
  payload: {
    alvo: Extract<Alteracao["payload"]["alvo"], { camada: "aluno" }>;
    chave: "prioridadeTrilha" | "trilhaObrigatoria";
  };
};

const atribuicaoNominal = (evento: Alteracao): evento is AtribuicaoNominal =>
  evento.payload.alvo.camada === "aluno" &&
  (evento.payload.chave === "prioridadeTrilha" ||
    evento.payload.chave === "trilhaObrigatoria");

export const assinaturaDoEvento = (evento: EventoDominio) => {
  if (evento.tipo !== "configuracao.alterada")
    return assinaturasEventos[evento.tipo];
  const configuracao = assinaturasEventos[evento.tipo];
  if (evento.payload.alvo.camada !== "aluno") return configuracao.coletivo;
  return atribuicaoNominal(evento) ? configuracao : configuracao.outraChave;
};

export const obrigacoesDoEvento = (evento: EventoDominio) =>
  assinaturaDoEvento(evento).worker;

export const escopoDoEvento = (evento: EventoDominio) =>
  evento.tipo === "configuracao.alterada"
    ? evento.payload.alvo.camada
    : assinaturasEventos[evento.tipo].escopo;

export type FatoAssinadoPorTopico = {
  [T in Tipo]: T extends "configuracao.alterada"
    ? AtribuicaoNominal
    : EventoPorTopico[T];
};
export type FatoDoConsumidor<
  C extends Canal,
  N extends ConsumidorDoCanal<C>,
> = FatoAssinadoPorTopico[TopicosDoConsumidor<C, N>];

export const fatoNominalRecomendacao = (
  fato: EventoDominio,
): fato is FatoDoConsumidor<"assincronas", "recomendacao"> =>
  fato.tipo === "matricula.criada" ||
  fato.tipo === "aula.concluida" ||
  fato.tipo === "curso.concluido" ||
  fato.tipo === "trilha.concluida" ||
  fato.tipo === "sinal.recebido" ||
  (fato.tipo === "configuracao.alterada" && atribuicaoNominal(fato));

export const titularDoFato = (
  fato:
    | AtribuicaoNominal
    | Extract<EventoDominio, { payload: { usuarioId: UsuarioId } }>,
) =>
  fato.tipo === "configuracao.alterada"
    ? fato.payload.alvo.alunoId
    : fato.payload.usuarioId;
