import { contrato, type LerBemEstarLigado } from "@mind/contrato";
import { implement } from "@orpc/server";
import { Effect } from "effect";

import type { criarServicoBanco } from "../../src/banco/servico";
import { ServicoBanco } from "../../src/banco/servico";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
import {
  auditarNegacaoBemEstar,
  auditarLeituraBemEstar,
  lerAgregadosBemEstar,
  lerMinhaEvolucao,
  lerQuestionarioAtivo,
  responderCheckin,
  type VerificarConsentimentoCheckin,
} from "./servico";

export const criarRotasBemEstar = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  lerBemEstarLigado: LerBemEstarLigado,
  verificarConsentimento: VerificarConsentimentoCheckin,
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
            Effect.catchTag("FalhaBloqueioBanco", (cause) =>
              Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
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
        return rodar(
          responderCheckin(context, input, verificarConsentimento).pipe(
            Effect.catchTags({
              ConsentimentoNaoConcedido: (cause) =>
                auditarNegacaoBemEstar(
                  context,
                  "bemEstar.responderCheckin",
                ).pipe(
                  Effect.andThen(
                    Effect.fail(
                      errors.SEM_PERMISSAO({
                        message: "O check-in exige consentimento",
                        cause,
                      }),
                    ),
                  ),
                ),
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
            Effect.catchTag("FalhaBloqueioBanco", (cause) =>
              Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
            ),
          ),
        );
      },
    ),
    minhaEvolucao: rotas.minhaEvolucao.handler(async ({ context, errors }) => {
      if (!(await lerBemEstarLigado(context)).valor)
        throw errors.CONFLITO({
          message: "O check-in está desligado na sua empresa",
        });
      return rodar(
        lerMinhaEvolucao(context).pipe(
          Effect.catchTag("FalhaBloqueioBanco", (cause) =>
            Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
          ),
        ),
      );
    }),
  };
};

export const criarRotaAgregadosBemEstar = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  lerBemEstarLigado: LerBemEstarLigado,
) => {
  const rota = implement(contrato.bemEstar.agregados).use(
    async ({ errors, next }) => {
      const contexto = await resolver.autenticado();
      if (contexto === null) throw errors.NAO_AUTENTICADO();
      return next({ context: contexto });
    },
  );
  const rodar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(operacao, ServicoBanco, banco),
        ),
      ),
    );
  return rota.handler(async ({ context, input, errors }) => {
    if (!context.papeis.includes("admin")) {
      await rodar(auditarNegacaoBemEstar(context, "bemEstar.agregados"));
      throw errors.SEM_PERMISSAO();
    }
    if (Date.parse(input.inicio) > Date.parse(input.fim))
      throw errors.ENTRADA_INVALIDA({
        message: "O início do período não pode ser depois do fim",
      });
    if (!(await lerBemEstarLigado(context)).valor) {
      await rodar(
        auditarLeituraBemEstar(context, "bemEstar.agregados").pipe(
          Effect.catchTag("FalhaBloqueioBanco", (cause) =>
            Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
          ),
        ),
      );
      return { pulso: [], temas: [] };
    }
    return rodar(
      lerAgregadosBemEstar(context, input).pipe(
        Effect.catchTag("FalhaBloqueioBanco", (cause) =>
          Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
        ),
      ),
    );
  });
};
