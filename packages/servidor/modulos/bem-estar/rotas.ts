import { contrato, type LerBemEstarLigado } from "@mind/contrato";
import { implement } from "@orpc/server";
import { Data, Effect } from "effect";

import type { criarServicoBanco } from "../../src/banco/servico";
import { ServicoBanco } from "../../src/banco/servico";
import {
  exigirSessao,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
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
  const rotas = implement(contrato.bemEstar).use(exigirSessao(resolver));
  const rodar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(emBanco(abrirBanco, operacao));
  const ligado = (contexto: Parameters<LerBemEstarLigado>[0]) =>
    lerLigado(lerBemEstarLigado, contexto);
  return {
    questionarioAtivo: rotas.questionarioAtivo.handler(({ context, errors }) =>
      rodar(
        Effect.gen(function* () {
          if (!(yield* ligado(context))) {
            const desligado: { readonly estado: "desligado" } = {
              estado: "desligado",
            };
            return desligado;
          }
          return yield* lerQuestionarioAtivo(context).pipe(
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
          );
        }),
      ),
    ),
    responderCheckin: rotas.responderCheckin.handler(
      ({ context, input, errors }) =>
        rodar(
          exigirLigado(ligado(context), () =>
            errors.CONFLITO({
              message: "O check-in está desligado na sua empresa",
            }),
          ).pipe(
            Effect.andThen(
              responderCheckin(context, input, verificarConsentimento),
            ),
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
        ),
    ),
    minhaEvolucao: rotas.minhaEvolucao.handler(({ context, errors }) =>
      rodar(
        exigirLigado(ligado(context), () =>
          errors.CONFLITO({
            message: "O check-in está desligado na sua empresa",
          }),
        ).pipe(
          Effect.andThen(lerMinhaEvolucao(context)),
          Effect.catchTag("FalhaBloqueioBanco", (cause) =>
            Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
          ),
        ),
      ),
    ),
  };
};

/** Abre o banco no escopo e executa a operação com ele. */
const emBanco = <A, E>(
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  operacao: Effect.Effect<A, E, ServicoBanco>,
) =>
  Effect.scoped(
    Effect.flatMap(abrirBanco, (banco) =>
      Effect.provideService(operacao, ServicoBanco, banco),
    ),
  );

/** Fronteira com a leitura de Configuração, que o contrato define em Promise. */
const lerLigado = (
  lerBemEstarLigado: LerBemEstarLigado,
  contexto: Parameters<LerBemEstarLigado>[0],
) =>
  Effect.tryPromise({
    try: () => lerBemEstarLigado(contexto),
    catch: (causa) => new FalhaLeituraBemEstarLigado({ causa }),
  }).pipe(Effect.map(({ valor }) => valor));

const exigirLigado = <E, F>(
  ligado: Effect.Effect<boolean, E>,
  desligado: () => F,
) =>
  Effect.flatMap(ligado, (valor) =>
    valor ? Effect.void : Effect.fail(desligado()),
  );

/** A leitura de "bem-estar ligado" na Configuração falhou. */
export class FalhaLeituraBemEstarLigado extends Data.TaggedError(
  "FalhaLeituraBemEstarLigado",
)<{ readonly causa: unknown }> {}

export const criarRotaAgregadosBemEstar = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  lerBemEstarLigado: LerBemEstarLigado,
) => {
  const rota = implement(contrato.bemEstar.agregados).use(
    exigirSessao(resolver),
  );
  return rota.handler(({ context, input, errors }) =>
    Effect.runPromise(
      emBanco(
        abrirBanco,
        Effect.gen(function* () {
          if (!context.papeis.includes("admin")) {
            yield* auditarNegacaoBemEstar(context, "bemEstar.agregados");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          if (Date.parse(input.inicio) > Date.parse(input.fim)) {
            return yield* Effect.fail(
              errors.ENTRADA_INVALIDA({
                message: "O início do período não pode ser depois do fim",
              }),
            );
          }
          if (!(yield* lerLigado(lerBemEstarLigado, context))) {
            yield* auditarLeituraBemEstar(context, "bemEstar.agregados");
            return { pulso: [], temas: [] };
          }
          return yield* lerAgregadosBemEstar(context, input);
        }).pipe(
          Effect.catchTag("FalhaBloqueioBanco", (cause) =>
            Effect.fail(errors.BLOQUEIO_BEM_ESTAR_INDISPONIVEL({ cause })),
          ),
        ),
      ),
    ),
  );
};
