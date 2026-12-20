import type { EventoDaEmpresa } from "./eventos";

export type FatoParaVinculo = Extract<
  EventoDaEmpresa,
  {
    tipo:
      | "matricula.criada"
      | "aula.iniciada"
      | "aula.concluida"
      | "trilha.concluida"
      | "presenca.registrada"
      | "inscricao.confirmada"
      | "sinal.recebido";
  }
>;

export type ContextoServicoVinculo = {
  readonly servico: "progresso" | "recomendacao" | "notificacoes";
  readonly fato: FatoParaVinculo;
};

export type VinculoPorFato =
  | {
      readonly situacao: "ativo";
      readonly empresaId: FatoParaVinculo["empresa"];
      readonly usuarioId: FatoParaVinculo["payload"]["usuarioId"];
    }
  | { readonly situacao: "ausente" };
