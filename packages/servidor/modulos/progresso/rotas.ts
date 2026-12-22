import {
  contrato,
  marcaAuditoria,
  type ContextoAutenticado,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type {
  AutorizarAcesso,
  criarDefinidores,
} from "../../src/rotas/contexto";
import type { FalhaProgresso, OperacoesProgresso } from "./portas";

export const criarRotasProgresso = (
  { autenticada, publica }: ReturnType<typeof criarDefinidores>,
  autorizar: AutorizarAcesso,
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
  const doAluno = <A>(
    context: ContextoAutenticado,
    recurso: Exclude<
      keyof typeof contrato.progresso,
      "selo" | "minhasReflexoes" | "doAluno"
    >,
    titular: Pick<ContextoAutenticado, "usuarioId" | "empresaId"> | null,
    operacao: Effect.Effect<A, FalhaProgresso>,
    signal: AbortSignal | undefined,
  ) =>
    Effect.runPromise(
      autorizar(
        context,
        contrato.progresso[recurso][marcaAuditoria],
        context.papeis.includes("aluno") &&
          (titular === null ||
            (titular.usuarioId === context.usuarioId &&
              titular.empresaId === context.empresaId)),
      ).pipe(Effect.andThen(noContrato(operacao))),
      { signal },
    );
  const p = contrato.progresso;
  return {
    matricular: autenticada(p.matricular).handler(
      ({ context, input, signal }) =>
        doAluno(
          context,
          "matricular",
          null,
          operacoes.matricular(context, input.cursoId),
          signal,
        ),
    ),
    meu: autenticada(p.meu).handler(({ context, signal }) =>
      doAluno(context, "meu", null, operacoes.meu(context), signal),
    ),
    minhasReflexoes: autenticada(p.minhasReflexoes).handler(
      ({ context, input: { aulaId, ...pagina } }) =>
        executar(operacoes.minhasReflexoes(context, aulaId, pagina)),
    ),
    paraRecomendacao: autenticada(p.paraRecomendacao).handler(
      ({ context, signal }) =>
        doAluno(
          context,
          "paraRecomendacao",
          null,
          operacoes.paraRecomendacao(context),
          signal,
        ),
    ),
    doAluno: autenticada(p.doAluno).handler(({ context, input }) =>
      executar(operacoes.doAluno(context, input.usuarioId)),
    ),
    doCurso: autenticada(p.doCurso).handler(({ context, input, signal }) =>
      doAluno(
        context,
        "doCurso",
        null,
        operacoes.doCurso(context, input.cursoId),
        signal,
      ),
    ),
    daAula: autenticada(p.daAula).handler(({ context, input, signal }) =>
      doAluno(
        context,
        "daAula",
        input.titular,
        operacoes.daAula(context, input.aulaId),
        signal,
      ),
    ),
    concluirAulaTexto: autenticada(p.concluirAulaTexto).handler(
      ({ context, input, signal }) =>
        doAluno(
          context,
          "concluirAulaTexto",
          null,
          operacoes.concluirAulaTexto(context, input.aulaId),
          signal,
        ),
    ),
    registrarAvancoVideo: autenticada(p.registrarAvancoVideo).handler(
      ({ context, input, signal }) =>
        doAluno(
          context,
          "registrarAvancoVideo",
          input.titular,
          operacoes.registrarAvancoVideo(
            context,
            input.aulaId,
            input.posicaoSegundos,
            input.trechos,
          ),
          signal,
        ),
    ),
    enviarReflexao: autenticada(p.enviarReflexao).handler(
      ({ context, input, signal }) =>
        doAluno(
          context,
          "enviarReflexao",
          null,
          operacoes.enviarReflexao(context, input.aulaId, input.texto),
          signal,
        ),
    ),
    definirMetaSemanal: autenticada(p.definirMetaSemanal).handler(
      ({ context, input, signal }) =>
        doAluno(
          context,
          "definirMetaSemanal",
          null,
          operacoes.definirMetaSemanal(context, input.aulasPorSemana),
          signal,
        ),
    ),
    selo: publica(p.selo).handler(({ input, signal }) =>
      Effect.runPromise(noContrato(operacoes.selo(input.codigoSelo)), {
        signal,
      }),
    ),
  };
};
