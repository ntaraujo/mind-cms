import { contrato, type ContextoAutenticado } from "@mind/contrato";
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
    recurso: keyof typeof contrato.progresso,
    titular: Pick<ContextoAutenticado, "usuarioId" | "empresaId"> | null,
    operacao: Effect.Effect<A, FalhaProgresso>,
  ) =>
    Effect.runPromise(
      autorizar(
        context,
        `progresso.${recurso}`,
        context.papeis.includes("aluno") &&
          (titular === null ||
            (titular.usuarioId === context.usuarioId &&
              titular.empresaId === context.empresaId)),
      ).pipe(Effect.andThen(noContrato(operacao))),
    );
  const p = contrato.progresso;
  return {
    matricular: autenticada(p.matricular).handler(({ context, input }) =>
      doAluno(
        context,
        "matricular",
        null,
        operacoes.matricular(context, input.cursoId),
      ),
    ),
    meu: autenticada(p.meu).handler(({ context }) =>
      doAluno(context, "meu", null, operacoes.meu(context)),
    ),
    minhasReflexoes: autenticada(p.minhasReflexoes).handler(
      ({ context, input: { aulaId, ...pagina } }) =>
        executar(operacoes.minhasReflexoes(context, aulaId, pagina)),
    ),
    paraRecomendacao: autenticada(p.paraRecomendacao).handler(({ context }) =>
      doAluno(
        context,
        "paraRecomendacao",
        null,
        operacoes.paraRecomendacao(context),
      ),
    ),
    doAluno: autenticada(p.doAluno).handler(({ context, input }) =>
      executar(operacoes.doAluno(context, input.usuarioId)),
    ),
    doCurso: autenticada(p.doCurso).handler(({ context, input }) =>
      doAluno(
        context,
        "doCurso",
        null,
        operacoes.doCurso(context, input.cursoId),
      ),
    ),
    daAula: autenticada(p.daAula).handler(({ context, input }) =>
      doAluno(
        context,
        "daAula",
        input.titular,
        operacoes.daAula(context, input.aulaId),
      ),
    ),
    concluirAulaTexto: autenticada(p.concluirAulaTexto).handler(
      ({ context, input }) =>
        doAluno(
          context,
          "concluirAulaTexto",
          null,
          operacoes.concluirAulaTexto(context, input.aulaId),
        ),
    ),
    registrarAvancoVideo: autenticada(p.registrarAvancoVideo).handler(
      ({ context, input }) =>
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
        ),
    ),
    enviarReflexao: autenticada(p.enviarReflexao).handler(
      ({ context, input }) =>
        doAluno(
          context,
          "enviarReflexao",
          null,
          operacoes.enviarReflexao(context, input.aulaId, input.texto),
        ),
    ),
    definirMetaSemanal: autenticada(p.definirMetaSemanal).handler(
      ({ context, input }) =>
        doAluno(
          context,
          "definirMetaSemanal",
          null,
          operacoes.definirMetaSemanal(context, input.aulasPorSemana),
        ),
    ),
    selo: publica(p.selo).handler(({ input }) =>
      executar(operacoes.selo(input.codigoSelo)),
    ),
  };
};
