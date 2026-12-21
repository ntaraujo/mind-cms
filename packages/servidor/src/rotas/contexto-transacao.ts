import type {
  AnySchema,
  ContextoInicialTransacaoTitular,
  ContractProcedure,
  Meta,
  RotaMarcada,
  errosBase,
} from "@mind/contrato";
import { implement } from "@orpc/server";

import type {
  AutorizacaoTransacao,
  TransacaoComContexto,
} from "../banco/servico";

export const criarDefinidorTransacaoTitular =
  (autenticar: AutorizacaoTransacao["autenticar"]) =>
  <
    I extends AnySchema,
    O extends AnySchema,
    E extends typeof errosBase,
    M extends Meta,
  >(
    rota: ContractProcedure<I, O, E, M> & RotaMarcada<"transacao-titular">,
  ) =>
    implement(rota)
      .$context<ContextoInicialTransacaoTitular>()
      .use(({ context, errors, next }) => {
        if (context.capacidadeTransacao === null)
          throw errors.NAO_AUTENTICADO();
        const transacao = autenticar(context.capacidadeTransacao);
        if (transacao === null) throw errors.NAO_AUTENTICADO();
        const titular = transacao.contexto;
        if ("escopo" in titular || titular.usuarioId === null)
          throw errors.SEM_PERMISSAO();
        const autorizado: {
          transacao: TransacaoComContexto;
          empresaId: typeof titular.empresaId;
          usuarioId: typeof titular.usuarioId;
        } = {
          transacao,
          empresaId: titular.empresaId,
          usuarioId: titular.usuarioId,
        };
        return next({ context: autorizado });
      });
