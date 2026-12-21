import { Data, Effect } from "effect";

/**
 * O que uma operação rejeitou ou lançou sem ser um `Error`. A tela não tem
 * como mostrar isso como falha: segue adiante como defeito, com o valor
 * original, e `Effect.runPromise` o rejeita sem alteração.
 */
class RejeicaoSemErro extends Data.TaggedClass("RejeicaoSemErro")<{
  readonly cause: unknown;
}> {}

const separar = (causa: unknown): Error | RejeicaoSemErro =>
  causa instanceof Error ? causa : new RejeicaoSemErro({ cause: causa });

const ehRejeicaoSemErro = (
  falha: Error | RejeicaoSemErro,
): falha is RejeicaoSemErro => falha instanceof RejeicaoSemErro;

const soErros = <A>(
  efeito: Effect.Effect<A, Error | RejeicaoSemErro>,
): Effect.Effect<A, Error> =>
  efeito.pipe(
    Effect.catchIf(ehRejeicaoSemErro, (rejeicao) => Effect.die(rejeicao.cause)),
  );

/**
 * Uma promessa como Effect. A falha que é `Error` fica no canal de erro do
 * jeito que veio, que é a causa original que a tela mostra.
 */
export const daPromessa = <A>(
  operacao: () => Promise<A>,
): Effect.Effect<A, Error> =>
  soErros(Effect.tryPromise({ try: () => operacao(), catch: separar }));

/** Um cálculo síncrono que pode lançar, como Effect, do mesmo jeito. */
export const doCalculo = <A>(calculo: () => A): Effect.Effect<A, Error> =>
  soErros(Effect.try({ try: calculo, catch: separar }));

/**
 * O padrão das ações da tela: a operação roda; se falha, a falha vai para
 * `aoFalhar`, com a causa original; e `aoTerminar` roda sempre no fim, tenha
 * a operação concluído ou falhado.
 */
export const executarNaTela = (
  operacao: () => Promise<void>,
  aoFalhar: (falha: Error) => void,
  aoTerminar: () => void,
): Promise<void> =>
  Effect.runPromise(
    daPromessa(operacao).pipe(
      Effect.catch((falha) => Effect.sync(() => aoFalhar(falha))),
      Effect.ensuring(Effect.sync(aoTerminar)),
    ),
  );
