import {
  contrato,
  descreverOrigemVisivel,
  type PrazosTitular,
  type RemoverTitularCliente,
} from "@mind/contrato";
import { Effect } from "effect";

import type { ServicoBanco } from "../../src/banco/servico";
import { implement } from "@orpc/server";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
import { lerAuditoria } from "./auditoria";
import { registrarConsentimento } from "./consentimentos";
import { mascararTexto } from "./mascaramento";
import { lerMinhaPrivacidade } from "./minha-privacidade";
import { atenderPedidoTitular, criarPedidoTitular } from "./pedidos";

type ExecutarPrivacidade = <A, E>(
  operacao: Effect.Effect<A, E, ServicoBanco>,
) => Promise<A>;

export const criarRotasPrivacidade = (
  resolver: ResolvedorContextos,
  executar: ExecutarPrivacidade,
  prazos: PrazosTitular,
  removerTitular: RemoverTitularCliente,
) => {
  const rotas = implement(contrato.privacidade).use(
    async ({ errors, next }) => {
      const contexto = await resolver.autenticado();
      if (contexto === null) throw errors.NAO_AUTENTICADO();
      return next({ context: contexto });
    },
  );
  return {
    mascararTexto: rotas.mascararTexto.handler(({ context, input }) =>
      executar(mascararTexto(context, input)),
    ),
    registrarConsentimento: rotas.registrarConsentimento.handler(
      ({ context, input, errors }) =>
        executar(
          registrarConsentimento(context, input).pipe(
            Effect.catchTag("TitularRemovido", (cause) =>
              Effect.fail(errors.SEM_PERMISSAO({ cause })),
            ),
          ),
        ),
    ),
    criarPedidoTitular: rotas.criarPedidoTitular.handler(
      ({ context, input, errors }) =>
        executar(
          criarPedidoTitular(context, input, prazos).pipe(
            Effect.catchTag("TitularRemovido", (cause) =>
              Effect.fail(errors.SEM_PERMISSAO({ cause })),
            ),
          ),
        ),
    ),
    atenderPedidoTitular: rotas.atenderPedidoTitular.handler(
      ({ context, input, errors }) =>
        executar(
          atenderPedidoTitular(context, input, removerTitular).pipe(
            Effect.catchTags({
              AcessoNegado: (cause) =>
                Effect.fail(errors.SEM_PERMISSAO({ cause })),
              PedidoNaoEncontrado: (cause) =>
                Effect.fail(errors.NAO_ENCONTRADO({ cause })),
              PedidoJaAtendido: (cause) =>
                Effect.fail(errors.CONFLITO({ cause })),
              FalhaRemocaoTitular: (cause) =>
                Effect.fail(errors.FALHA_REMOCAO_TITULAR({ cause })),
            }),
          ),
        ),
    ),
    lerAuditoria: rotas.lerAuditoria.handler(({ context, errors }) =>
      executar(
        lerAuditoria(context).pipe(
          Effect.catchTag("AcessoNegado", (cause) =>
            Effect.fail(errors.SEM_PERMISSAO({ cause })),
          ),
        ),
      ),
    ),
    explicarItem: rotas.explicarItem.handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
    minhaPrivacidade: rotas.minhaPrivacidade.handler(({ context }) =>
      executar(lerMinhaPrivacidade(context)),
    ),
  };
};
