/** A falha de quando o prazo vence, para a tela dizer só isso. */
export class PrazoVencido extends Error {}

/**
 * Toda espera do aparelho tem prazo. A operação recebe um sinal que é
 * cancelado quando o prazo vence, e a promessa falha com a mensagem dada,
 * em vez de ficar esperando para sempre.
 */
export const comPrazo = <T>(
  prazoMs: number,
  mensagem: string,
  operacao: (sinal: AbortSignal) => Promise<T>,
): Promise<T> => {
  const controle = new AbortController();
  return new Promise<T>((resolver, rejeitar) => {
    const relogio = setTimeout(() => {
      const falha = new PrazoVencido(mensagem);
      controle.abort(falha);
      rejeitar(falha);
    }, prazoMs);
    operacao(controle.signal).then(
      (valor) => {
        clearTimeout(relogio);
        resolver(valor);
      },
      (erro: unknown) => {
        clearTimeout(relogio);
        rejeitar(erro);
      },
    );
  });
};
