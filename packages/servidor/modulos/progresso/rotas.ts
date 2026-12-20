import { progressoContrato, type RotaImplementavel } from "@mind/contrato";
import { Effect } from "effect";
import { ORPCError } from "@orpc/server";

import {
  AcessoProgressoAdminNegado,
  ServicoBanco,
  type BancoComContexto,
} from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { ConflitoProgresso, ProgressoNaoEncontrado } from "./dependencias";
import type { criarLeitorProgressoAdmin } from "./administracao";
import type { criarServicoProgresso } from "./servico";

export const criarRotasProgresso = (
  { autenticada, publica }: ReturnType<typeof criarDefinidores>,
  banco: BancoComContexto,
  servico: ReturnType<typeof criarServicoProgresso>,
  lerProgressoAdmin: ReturnType<typeof criarLeitorProgressoAdmin>,
) => {
  const executar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(
      Effect.scoped(
        operacao.pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) => {
            if (causa instanceof AcessoProgressoAdminNegado) {
              return new ORPCError("SEM_PERMISSAO", {
                status: 403,
                cause: causa,
              });
            }
            if (causa instanceof ProgressoNaoEncontrado) {
              return new ORPCError("NAO_ENCONTRADO", {
                status: 404,
                cause: causa,
              });
            }
            if (causa instanceof ConflitoProgresso) {
              return new ORPCError("CONFLITO", {
                status: 409,
                message: causa.motivo,
                cause: causa,
              });
            }
            return new ORPCError("INTERNAL_SERVER_ERROR", { cause: causa });
          }),
        ),
      ),
    );
  const aluno = <T extends RotaImplementavel<"autenticado">>(rota: T) =>
    autenticada(rota).use(({ context, errors, next }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return next();
    });

  return {
    matricular: aluno(progressoContrato.matricular).handler(
      ({ input, context }) => {
        return executar(servico.matricular(context, input.cursoId));
      },
    ),
    meu: aluno(progressoContrato.meu).handler(({ context }) => {
      return executar(servico.meu(context));
    }),
    doAluno: autenticada(progressoContrato.doAluno).handler(
      ({ input, context }) =>
        executar(lerProgressoAdmin(context, input.usuarioId)),
    ),
    doCurso: aluno(progressoContrato.doCurso).handler(({ input, context }) => {
      return executar(servico.doCurso(context, input.cursoId));
    }),
    daAula: aluno(progressoContrato.daAula).handler(({ input, context }) => {
      return executar(servico.daAula(context, input.aulaId));
    }),
    concluirAulaTexto: aluno(progressoContrato.concluirAulaTexto).handler(
      ({ input, context }) => {
        return executar(servico.concluirAulaTexto(context, input.aulaId));
      },
    ),
    registrarAvancoVideo: aluno(progressoContrato.registrarAvancoVideo).handler(
      ({ input, context }) => {
        return executar(
          servico.registrarAvancoVideo(
            context,
            input.aulaId,
            input.posicaoSegundos,
            input.trechos,
          ),
        );
      },
    ),
    enviarReflexao: aluno(progressoContrato.enviarReflexao).handler(
      ({ input, context }) => {
        return executar(
          servico.enviarReflexao(context, input.aulaId, input.texto),
        );
      },
    ),
    definirMetaSemanal: aluno(progressoContrato.definirMetaSemanal).handler(
      ({ input, context }) => {
        return executar(
          servico.definirMetaSemanal(context, input.aulasPorSemana),
        );
      },
    ),
    lerCertificados: aluno(progressoContrato.lerCertificados).handler(
      ({ context }) => {
        return executar(servico.lerCertificados(context));
      },
    ),
    selo: publica(progressoContrato.selo).handler(({ input }) =>
      executar(servico.selo(input.codigoSelo)),
    ),
  };
};
