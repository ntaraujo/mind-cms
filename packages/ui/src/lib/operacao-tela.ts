/**
 * O que uma operação rejeitou sem ser um `Error`. Vira um `Error` com o
 * valor original na causa, para a tela mostrar a falha sem perdê-lo.
 */
export class RejeicaoSemErro extends Error {
  constructor(cause: unknown) {
    super("A operação falhou sem um Error", { cause });
    this.name = "RejeicaoSemErro";
  }
}

const separar = (causa: unknown): Error =>
  causa instanceof Error ? causa : new RejeicaoSemErro(causa);

/** O resultado de uma operação da tela, como valor: nada é lançado adiante. */
export type Resultado<A> =
  | { readonly ok: true; readonly valor: A }
  | { readonly ok: false; readonly falha: Error };

/**
 * Roda a operação e devolve o resultado. A falha que é `Error` vem do jeito
 * que veio, que é a causa original que a tela mostra.
 */
export const resultadoDe = <A>(
  operacao: () => A | PromiseLike<A>,
): Promise<Resultado<A>> =>
  Promise.resolve()
    .then(operacao)
    .then(
      (valor): Resultado<A> => ({ ok: true, valor }),
      (causa: unknown): Resultado<A> => ({ ok: false, falha: separar(causa) }),
    );

/**
 * O padrão das ações da tela: a operação roda; se falha, a falha vai para
 * `aoFalhar`, com a causa original; e `aoTerminar` roda sempre no fim, tenha
 * a operação concluído ou falhado.
 */
export const executarNaTela = async (
  operacao: () => Promise<void>,
  aoFalhar: (falha: Error) => void,
  aoTerminar: () => void,
): Promise<void> => {
  const resultado = await resultadoDe(operacao);
  if (!resultado.ok) aoFalhar(resultado.falha);
  aoTerminar();
};

/** O texto da falha para a tela: a mensagem do erro, ou o valor rejeitado. */
export const motivoDe = (falha: Error): string =>
  falha instanceof RejeicaoSemErro ? String(falha.cause) : falha.message;
