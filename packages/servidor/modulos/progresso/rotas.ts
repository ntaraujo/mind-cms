import { contrato } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import { exigir, type criarDefinidores } from "../../src/rotas/contexto";
import type { FalhaProgresso, OperacoesProgresso } from "./portas";

export const criarRotasProgresso = (
  { autenticada, publica }: ReturnType<typeof criarDefinidores>,
  operacoes: OperacoesProgresso,
) => {
  const noContrato = <A>(operacao: Effect.Effect<A, FalhaProgresso>) =>
    operacao.pipe(
      Effect.mapError((erro) => {
        switch (erro.tipo) {
          case "nao_encontrado":
            return new ORPCError("NAO_ENCONTRADO", {
              status: 404,
              cause: erro,
            });
          case "sem_permissao":
            return new ORPCError("SEM_PERMISSAO", {
              status: 403,
              cause: erro,
            });
          case "conflito":
            return new ORPCError("CONFLITO", { status: 409, cause: erro });
          case "interno":
            return new ORPCError("INTERNAL_SERVER_ERROR", { cause: erro });
        }
      }),
    );
  const executar = <A>(operacao: Effect.Effect<A, FalhaProgresso>) =>
    Effect.runPromise(noContrato(operacao));
  /** A operação só vale para o próprio titular da sessão. */
  const doTitular = <A>(
    context: { readonly usuarioId: string; readonly empresaId: string },
    titular: { readonly usuarioId: string; readonly empresaId: string },
    operacao: Effect.Effect<A, FalhaProgresso>,
  ) =>
    exigir(
      titular.usuarioId === context.usuarioId &&
        titular.empresaId === context.empresaId,
      () => new ORPCError("SEM_PERMISSAO", { status: 403 }),
    ).pipe(Effect.andThen(noContrato(operacao)));
  const p = contrato.progresso;
  return {
    matricular: autenticada(p.matricular).handler(({ context, input }) =>
      executar(operacoes.matricular(context, input.cursoId)),
    ),
    meu: autenticada(p.meu).handler(({ context, signal }) =>
      Effect.runPromise(noContrato(operacoes.meu(context)), { signal }),
    ),
    minhasReflexoes: autenticada(p.minhasReflexoes).handler(
      ({ context, input: { aulaId, ...pagina } }) =>
        executar(operacoes.minhasReflexoes(context, aulaId, pagina)),
    ),
    paraRecomendacao: autenticada(p.paraRecomendacao).handler(
      ({ context, signal }) =>
        Effect.runPromise(noContrato(operacoes.paraRecomendacao(context)), {
          signal,
        }),
    ),
    doAluno: autenticada(p.doAluno).handler(({ context, input }) =>
      executar(operacoes.doAluno(context, input.usuarioId)),
    ),
    doCurso: autenticada(p.doCurso).handler(({ context, input, signal }) =>
      Effect.runPromise(noContrato(operacoes.doCurso(context, input.cursoId)), {
        signal,
      }),
    ),
    daAula: autenticada(p.daAula).handler(({ context, input, signal }) =>
      Effect.runPromise(
        doTitular(context, input.titular, operacoes.daAula(context, input.aulaId)),
        { signal },
      ),
    ),
    concluirAulaTexto: autenticada(p.concluirAulaTexto).handler(
      ({ context, input }) =>
        executar(operacoes.concluirAulaTexto(context, input.aulaId)),
    ),
    registrarAvancoVideo: autenticada(p.registrarAvancoVideo).handler(
      ({ context, input }) =>
        Effect.runPromise(
          doTitular(
            context,
            input.titular,
            operacoes.registrarAvancoVideo(
              context,
              input.aulaId,
              input.posicaoSegundos,
              input.trechos,
            ),
          ),
        ),
    ),
    enviarReflexao: autenticada(p.enviarReflexao).handler(
      ({ context, input }) =>
        executar(operacoes.enviarReflexao(context, input.aulaId, input.texto)),
    ),
    definirMetaSemanal: autenticada(p.definirMetaSemanal).handler(
      ({ context, input }) =>
        executar(operacoes.definirMetaSemanal(context, input.aulasPorSemana)),
    ),
    selo: publica(p.selo).handler(({ input, signal }) =>
      Effect.runPromise(noContrato(operacoes.selo(input.codigoSelo)), { signal }),
    ),
  };
};
