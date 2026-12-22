import {
  contrato,
  marcaAuditoria,
  empresaIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
} from "@mind/contrato";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type {
  AutorizarAcesso,
  criarDefinidores,
} from "../../src/rotas/contexto";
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
}

export const criarRotasEmpresas = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  abrirBanco: Effect.Effect<BancoComContexto>,
  autorizar: AutorizarAcesso,
) => {
  const executar = <A, E>(
    contexto: ContextoAutenticado,
    empresaId: EmpresaId,
    plataforma: boolean,
    erros: ErrosEmpresas,
    operacao: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        // Só as rotas de plataforma autenticada escolhem o alvo. O ID do
        // autor não muda; fato e evento compartilham o contexto da empresa-alvo.
        return yield* banco.executar(
          { usuarioId: contexto.usuarioId, empresaId },
          (tx) =>
            plataforma
              ? habilitarAcessoPlataforma(tx).pipe(Effect.andThen(operacao(tx)))
              : operacao(tx),
        );
      }),
    ).pipe(
      Effect.catchIf(
        (erro) => erro instanceof EmpresaNaoEncontrada,
        (cause) => Effect.fail(erros.NAO_ENCONTRADO({ cause })),
      ),
    );

  const rotas = contrato.empresas;
  return {
    existe: autenticada(rotas.existe).handler(({ context, input, errors }) =>
      Effect.runPromise(
        autorizar(
          context,
          contrato.empresas.existe[marcaAuditoria],
          context.papeis.includes("plataforma"),
        ).pipe(
          Effect.andThen(
            executar(context, input.empresaId, false, errors, (tx) =>
              existeEmpresa(tx, input.empresaId),
            ),
          ),
        ),
      ),
    ),
    listar: autenticada(rotas.listar).handler(({ context, errors }) =>
      Effect.runPromise(
        autorizar(
          context,
          contrato.empresas.listar[marcaAuditoria],
          context.papeis.includes("plataforma"),
        ).pipe(
          Effect.andThen(
            executar(context, context.empresaId, true, errors, listarEmpresas),
          ),
        ),
      ),
    ),
    criar: autenticada(rotas.criar).handler(({ context, errors, input }) => {
      const empresa = {
        id: empresaIdSchema.parse(crypto.randomUUID()),
        nome: input.nome,
        pacote: input.pacote,
        retencao: input.retencao,
      };
      return Effect.runPromise(
        autorizar(
          context,
          contrato.empresas.criar[marcaAuditoria],
          context.papeis.includes("plataforma"),
        ).pipe(
          Effect.andThen(
            executar(context, empresa.id, true, errors, (tx) =>
              criarEmpresa(tx, empresa),
            ),
          ),
        ),
      );
    }),
    alterarPacote: autenticada(rotas.alterarPacote).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          autorizar(
            context,
            contrato.empresas.alterarPacote[marcaAuditoria],
            context.papeis.includes("plataforma"),
          ).pipe(
            Effect.andThen(
              executar(context, input.empresaId, true, errors, (tx) =>
                alterarPacote(tx, input.empresaId, input.pacote),
              ),
            ),
          ),
        ),
    ),
    alterarRetencao: autenticada(rotas.alterarRetencao).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          autorizar(
            context,
            contrato.empresas.alterarRetencao[marcaAuditoria],
            context.papeis.includes("plataforma"),
          ).pipe(
            Effect.andThen(
              executar(context, input.empresaId, true, errors, (tx) =>
                alterarRetencao(tx, input.empresaId, input.retencao),
              ),
            ),
          ),
        ),
    ),
    configuracao: autenticada(rotas.configuracao).handler(
      ({ context, errors, signal }) =>
        Effect.runPromise(
          autorizar(
            context,
            contrato.empresas.configuracao[marcaAuditoria],
            context.papeis.includes("admin") ||
              context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(
              executar(
                context,
                context.empresaId,
                false,
                errors,
                obterConfiguracaoEmpresa,
              ),
            ),
          ),
          { signal },
        ),
    ),
    propria: autenticada(rotas.propria).handler(({ context, errors }) =>
      Effect.runPromise(
        autorizar(
          context,
          contrato.empresas.propria[marcaAuditoria],
          context.papeis.includes("admin"),
        ).pipe(
          Effect.andThen(
            executar(
              context,
              context.empresaId,
              false,
              errors,
              obterEmpresaPropria,
            ),
          ),
        ),
      ),
    ),
  };
};
