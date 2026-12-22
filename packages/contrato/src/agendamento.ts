import type {
  EmpresaId,
  EventoDominio,
  EventoDominioId,
  TutorExpiracao,
  AcaoExpurgoMarcador,
} from "./index";

export type AcaoDeDominio = TutorExpiracao | AcaoExpurgoMarcador;

export interface ReferenciaCoordenacao {
  readonly geracao: string;
  readonly empresaId: EmpresaId | null;
  readonly tipo:
    | EventoDominio["tipo"]
    | AcaoDeDominio["tipo"]
    | "webhooks"
    | "tutor.indexar";
}

export type DespertarCoordenacao =
  | {
      readonly tipo: "publicar";
      readonly referencias: readonly ReferenciaCoordenacao[];
    }
  | { readonly tipo: "executar"; readonly referencia: ReferenciaCoordenacao }
  | {
      readonly tipo: "webhooks";
      readonly referencia: ReferenciaCoordenacao;
      readonly eventoId: EventoDominioId;
    };

/** Mensagem interna do alarme nativo. Cada operação define a sua ação no contrato. */
export interface AgendamentoDuravel<Acao> {
  readonly executarEm: string;
  readonly acao: Acao;
}
