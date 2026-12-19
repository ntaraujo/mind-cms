import {
  contrato,
  descreverOrigemVisivel,
  type PrazosTitular,
} from "@mind/contrato";
import { Effect } from "effect";

import type { ServicoBanco } from "../../src/banco/servico";
import {
  criarDefinidores,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import { lerAuditoria } from "./auditoria";
import { registrarConsentimento } from "./consentimentos";
import { mascararTexto } from "./mascaramento";
import { atenderPedidoTitular, criarPedidoTitular } from "./pedidos";

type ExecutarPrivacidade = <A, E>(
  operacao: Effect.Effect<A, E, ServicoBanco>,
) => Promise<A>;

export const criarRotasPrivacidade = (
  resolver: ResolvedorContextos,
  executar: ExecutarPrivacidade,
  prazos: PrazosTitular,
) => {
  const rotas = contrato.privacidade;
  const { autenticada } = criarDefinidores(resolver);
  return {
    mascararTexto: autenticada(rotas.mascararTexto).handler(
      ({ context, input }) => executar(mascararTexto(context, input)),
    ),
    registrarConsentimento: autenticada(rotas.registrarConsentimento).handler(
      ({ context, input, errors }) =>
        executar(
          registrarConsentimento(context, input).pipe(
            Effect.catchTag("TitularRemovido", (cause) =>
              Effect.fail(errors.SEM_PERMISSAO({ cause })),
            ),
          ),
        ),
    ),
    criarPedidoTitular: autenticada(rotas.criarPedidoTitular).handler(
      ({ context, input, errors }) =>
        executar(
          criarPedidoTitular(context, input, prazos).pipe(
            Effect.catchTag("TitularRemovido", (cause) =>
              Effect.fail(errors.SEM_PERMISSAO({ cause })),
            ),
          ),
        ),
    ),
    atenderPedidoTitular: autenticada(rotas.atenderPedidoTitular).handler(
      ({ context, input, errors }) =>
        executar(
          atenderPedidoTitular(context, input).pipe(
            Effect.catchTags({
              AcessoNegado: (cause) =>
                Effect.fail(errors.SEM_PERMISSAO({ cause })),
              PedidoNaoEncontrado: (cause) =>
                Effect.fail(errors.NAO_ENCONTRADO({ cause })),
              PedidoJaAtendido: (cause) =>
                Effect.fail(errors.CONFLITO({ cause })),
            }),
          ),
        ),
    ),
    lerAuditoria: autenticada(rotas.lerAuditoria).handler(
      ({ context, errors }) =>
        executar(
          lerAuditoria(context).pipe(
            Effect.catchTag("AcessoNegado", (cause) =>
              Effect.fail(errors.SEM_PERMISSAO({ cause })),
            ),
          ),
        ),
    ),
    explicarItem: autenticada(rotas.explicarItem).handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
  };
};
