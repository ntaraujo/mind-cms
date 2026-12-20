import {
  bemEstarContrato,
  finalidadeCheckinBemEstar,
  type ClienteContrato,
  type LerBemEstarLigado,
} from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  CheckinConflito,
  QuestionarioNaoConfigurado,
  RespostasInvalidas,
  auditarNegacaoBemEstar,
  lerAgregadosBemEstar,
  lerMinhaEvolucao,
  lerQuestionarioAtivo,
  responderCheckin,
} from "./servico";

export const criarRotasBemEstar = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  lerBemEstarLigado: LerBemEstarLigado,
  minhaPrivacidade: ClienteContrato["privacidade"]["minhaPrivacidade"],
) => {
  const rodar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(operacao, ServicoBanco, banco),
        ),
      ),
    );
  return {
    questionarioAtivo: autenticada(bemEstarContrato.questionarioAtivo).handler(
      async ({ context, errors }) => {
        if (!(await lerBemEstarLigado(context)).valor)
          return { estado: "desligado" };
        return rodar(
          lerQuestionarioAtivo(context).pipe(
            Effect.catchTag("QuestionarioNaoConfigurado", (cause) =>
              Effect.fail(
                errors.CONFLITO({
                  message: "O question├írio da empresa n├úo foi configurado",
                  cause,
                }),
              ),
            ),
          ),
        );
      },
    ),
    responderCheckin: autenticada(bemEstarContrato.responderCheckin).handler(
      async ({ context, input, errors }) => {
        if (!(await lerBemEstarLigado(context)).valor)
          throw errors.CONFLITO({
            message: "O check-in de bem-estar est├í desligado na sua empresa",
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
            message: "O check-in s├│ ├® guardado com o seu consentimento",
          });
        }
        return rodar(
          responderCheckin(context, input).pipe(
            Effect.catchTag(
              "QuestionarioNaoConfigurado",
              (cause: QuestionarioNaoConfigurado) =>
                Effect.fail(
                  errors.CONFLITO({
                    message: "O question├írio da empresa n├úo foi configurado",
                    cause,
                  }),
                ),
            ),
            Effect.catchTag("CheckinConflito", (cause: CheckinConflito) =>
              Effect.fail(
                errors.CONFLITO({
                  message: "N├úo h├í check-in pendente para esse question├írio",
                  cause,
                }),
              ),
            ),
            Effect.catchTag("RespostasInvalidas", (cause: RespostasInvalidas) =>
              Effect.fail(
                errors.ENTRADA_INVALIDA({
                  message: "Responda todas as perguntas dentro da escala",
                  cause,
                }),
              ),
            ),
          ),
        );
      },
    ),
    minhaEvolucao: autenticada(bemEstarContrato.minhaEvolucao).handler(
      async ({ context, errors }) => {
        if (!(await lerBemEstarLigado(context)).valor)
          throw errors.CONFLITO({
            message: "O check-in de bem-estar est├í desligado na sua empresa",
          });
        return rodar(lerMinhaEvolucao(context));
      },
    ),
    agregados: autenticada(bemEstarContrato.agregados).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("admin")) {
          await rodar(auditarNegacaoBemEstar(context, "bemEstar.agregados"));
          throw errors.SEM_PERMISSAO();
        }
        if (Date.parse(input.inicio) > Date.parse(input.fim))
          throw errors.ENTRADA_INVALIDA({
            message: "O in├¡cio do per├¡odo n├úo pode ser depois do fim",
          });
        if (!(await lerBemEstarLigado(context)).valor)
          return { pulso: [], temas: [] };
        return rodar(lerAgregadosBemEstar(context, input));
      },
    ),
  };
};
