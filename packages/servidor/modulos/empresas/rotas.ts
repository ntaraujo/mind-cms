import {
  contrato,
  empresaIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type Papel,
} from "@mind/contrato";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  alterarPacote,
  alterarRetencao,
  criarEmpresa,
  EmpresaNaoEncontrada,
  existeEmpresa,
  habilitarAcessoPlataforma,
  listarEmpresas,
  obterEmpresaPropria,
  obterConfiguracaoEmpresa,
} from "./operacoes";

interface ErrosEmpresas {
  readonly NAO_ENCONTRADO: (opcoes: {
    readonly cause: EmpresaNaoEncontrada;
  }) => Error;
  readonly SEM_PERMISSAO: () => Error;
}

export const criarRotasEmpresas = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
  const verificar = (
    contexto: ContextoAutenticado,
    papel: Papel,
    erros: ErrosEmpresas,
  ) => {
    if (!contexto.papeis.includes(papel)) {
      throw erros.SEM_PERMISSAO();
    }
  };

  const executar = <A, E>(
    contexto: ContextoAutenticado,
    empresaId: EmpresaId,
    plataforma: boolean,
    erros: ErrosEmpresas,
    operacao: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
    signal: AbortSignal | undefined,
  ) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const banco = yield* abrirBanco;
          // Só as rotas de plataforma autenticada escolhem o alvo. O ID do
          // autor não muda; fato e evento compartilham o contexto da empresa-alvo.
          return yield* banco.executar(
            { usuarioId: contexto.usuarioId, empresaId },
            (tx) =>
              plataforma
                ? habilitarAcessoPlataforma(tx).pipe(
                    Effect.andThen(operacao(tx)),
                  )
                : operacao(tx),
          );
        }),
      ).pipe(
        Effect.catchIf(
          (erro) => erro instanceof EmpresaNaoEncontrada,
          (cause) => Effect.fail(erros.NAO_ENCONTRADO({ cause })),
        ),
      ),
      { signal },
    );

  const rotas = contrato.empresas;
  return {
    existe: autenticada(rotas.existe).handler(
      ({ context, input, errors, signal }) => {
        verificar(context, "plataforma", errors);
        return executar(
          context,
          input.empresaId,
          false,
          errors,
          (tx) => existeEmpresa(tx, input.empresaId),
          signal,
        );
      },
    ),
    listar: autenticada(rotas.listar).handler(({ context, errors, signal }) => {
      verificar(context, "plataforma", errors);
      return executar(
        context,
        context.empresaId,
        true,
        errors,
        listarEmpresas,
        signal,
      );
    }),
    criar: autenticada(rotas.criar).handler(
      ({ context, errors, input, signal }) => {
        verificar(context, "plataforma", errors);
        const empresa = {
          id: empresaIdSchema.parse(crypto.randomUUID()),
          ...input,
        };
        return executar(
          context,
          empresa.id,
          true,
          errors,
          (tx) => criarEmpresa(tx, empresa),
          signal,
        );
      },
    ),
    alterarPacote: autenticada(rotas.alterarPacote).handler(
      ({ context, errors, input, signal }) => {
        verificar(context, "plataforma", errors);
        return executar(
          context,
          input.empresaId,
          true,
          errors,
          (tx) => alterarPacote(tx, input.empresaId, input.pacote),
          signal,
        );
      },
    ),
    alterarRetencao: autenticada(rotas.alterarRetencao).handler(
      ({ context, errors, input, signal }) => {
        verificar(context, "plataforma", errors);
        return executar(
          context,
          input.empresaId,
          true,
          errors,
          (tx) => alterarRetencao(tx, input.empresaId, input.retencao),
          signal,
        );
      },
    ),
    configuracao: autenticada(rotas.configuracao).handler(
      ({ context, errors, signal }) => {
        if (
          !context.papeis.includes("admin") &&
          !context.papeis.includes("aluno")
        ) {
          throw errors.SEM_PERMISSAO();
        }
        return executar(
          context,
          context.empresaId,
          false,
          errors,
          obterConfiguracaoEmpresa,
          signal,
        );
      },
    ),
    propria: autenticada(rotas.propria).handler(
      ({ context, errors, signal }) => {
        verificar(context, "admin", errors);
        return executar(
          context,
          context.empresaId,
          false,
          errors,
          obterEmpresaPropria,
          signal,
        );
      },
    ),
  };
};
