/** Mensagem interna do alarme nativo. Cada operação define a sua ação no contrato. */
export interface AgendamentoDuravel<Acao> {
  readonly executarEm: string;
  readonly acao: Acao;
}
