import {
  contrato,
  finalidadeCheckinBemEstar,
  type ClienteContrato,
  type LerBemEstarLigado,
} from "@mind/contrato";
import { implement } from "@orpc/server";
import { Effect } from "effect";

import type { criarServicoBanco } from "../../src/banco/servico";
import { ServicoBanco } from "../../src/banco/servico";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
import {
  auditarNegacaoBemEstar,
  lerMinhaEvolucao,
  lerQuestionarioAtivo,
  responderCheckin,
} from "./servico";

export const criarRotasBemEstar = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  lerBemEstarLigado: LerBemEstarLigado,
  minhaPrivacidade: ClienteContrato["privacidade"]["minhaPrivacidade"],
) => {
  const rotas = implement(contrato.bemEstar).use(async ({ errors, next }) => {
    const contexto = await resolver.autenticado();
    if (contexto === null) throw errors.NAO_AUTENTICADO();
    return next({ context: contexto });
  });
  const rodar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(operacao, ServicoBanco, banco),
        ),
      ),
    );
  return {
    questionarioAtivo: rotas.questionarioAtivo.handler(
      async ({ context, errors }) => {
        if (!(await lerBemEstarLigado(context)).valor)
          return { estado: "desligado" };
        return rodar(
          lerQuestionarioAtivo(context).pipe(
            Effect.catchTag("QuestionarioNaoConfigurado", (cause) =>
              Effect.fail(
                errors.CONFLITO({
                  message: "Questionário não configurado",
                  cause,
                }),
              ),
            ),
          ),
        );
      },
    ),
    responderCheckin: rotas.responderCheckin.handler(
      async ({ context, input, errors }) => {
        if (!(await lerBemEstarLigado(context)).valor)
          throw errors.CONFLITO({
            message: "O check-in está desligado na sua empresa",
          });
        const { consentimentos } = await minhaPrivacidade();
        if (
          !consentimentos.some(
            (item) =>
              item.id === input.consentimentoId &&
              item.finalidade === finalidadeCheckinBemEstar &&
              item.decisao === "concedido",
          )
        ) {
          await rodar(
            auditarNegacaoBemEstar(context, "bemEstar.responderCheckin"),
          );
          throw errors.SEM_PERMISSAO({
            message: "O check-in exige consentimento",
          });
        }
        return rodar(
          responderCheckin(context, input).pipe(
            Effect.catchTags({
              QuestionarioNaoConfigurado: (cause) =>
                Effect.fail(
                  errors.CONFLITO({
                    message: "Questionário não configurado",
                    cause,
                  }),
                ),
              CheckinConflito: (cause) =>
                Effect.fail(
                  errors.CONFLITO({
                    message: "Não há check-in pendente para esse questionário",
                    cause,
                  }),
                ),
              RespostasInvalidas: (cause) =>
                Effect.fail(
                  errors.ENTRADA_INVALIDA({
                    message: "Responda todas as perguntas dentro da escala",
                    cause,
                  }),
                ),
            }),
          ),
        );
      },
    ),
    minhaEvolucao: rotas.minhaEvolucao.handler(async ({ context, errors }) => {
      if (!(await lerBemEstarLigado(context)).valor)
        throw errors.CONFLITO({
          message: "O check-in está desligado na sua empresa",
        });
      return rodar(lerMinhaEvolucao(context));
    }),
  };
};
