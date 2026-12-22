import {
  configuracaoContrato,
  configuracaoEscoposApi,
  type CredencialGestao,
  type EmpresaId,
  type OrigemSobrescrita,
} from "@mind/contrato";
import { Effect } from "effect";

import {
  ServicoBanco,
  type ContextoBanco,
  type ContextoGlobalConfiguracao,
  type criarServicoBanco,
} from "../../src/banco/servico";
import {
  recusarComAuditoria,
  type criarDefinidores,
} from "../../src/rotas/contexto";
import {
  gravarSobrescrita,
  lerConfiguracao,
  lerMinhaConfiguracao,
  listarSobrescritas,
  registrarAuditoriaMinhaConfiguracao,
  removerSobrescrita,
} from "./servico";

type Autorizacao<Banco> = {
  readonly banco: Banco;
  readonly origem: OrigemSobrescrita;
};

const autorizarEmpresa = (
  credencial: CredencialGestao,
  escopo: keyof typeof configuracaoEscoposApi,
  empresaId: EmpresaId,
): Autorizacao<ContextoBanco> | null => {
  if (credencial.tipo === "chave-api") {
    const { contexto } = credencial;
    return empresaId === contexto.empresaId &&
      contexto.escopos.includes(configuracaoEscoposApi[escopo])
      ? {
          banco: { empresaId, usuarioId: null },
          origem: { tipo: "chaveApi", chaveApiId: contexto.chaveApiId },
        }
      : null;
  }

  const { contexto } = credencial;
  const plataforma = contexto.papeis.includes("plataforma");
  if (
    !plataforma &&
    !(contexto.papeis.includes("admin") && empresaId === contexto.empresaId)
  ) {
    return null;
  }
  return {
    banco: { empresaId, usuarioId: contexto.usuarioId },
    origem: { tipo: "usuario", usuarioId: contexto.usuarioId },
  };
};

const autorizarGlobal = (
  credencial: CredencialGestao,
): Autorizacao<ContextoGlobalConfiguracao> | null => {
  if (
    credencial.tipo !== "sessao" ||
    !credencial.contexto.papeis.includes("plataforma")
  ) {
    return null;
  }
  const { usuarioId } = credencial.contexto;
  return {
    banco: { escopo: "configuracao-global", usuarioId },
    origem: { tipo: "usuario", usuarioId },
  };
};

export const criarRotasConfiguracao = (
  { autenticada, comSessaoOuChaveApi }: ReturnType<typeof criarDefinidores>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
) => {
  const rodar = <A, E>(operacao: Effect.Effect<A, E, ServicoBanco>) =>
    Effect.runPromise(
      Effect.scoped(
        abrirBanco.pipe(
          Effect.flatMap((banco) =>
            Effect.provideService(operacao, ServicoBanco, banco),
          ),
        ),
      ),
    );

  /** Executa com o acesso autorizado; sem acesso, falha com o erro dado. */
  const comAcesso = <T, A, E, F>(
    acesso: T | null,
    semPermissao: () => F,
    operacao: (acesso: T) => Effect.Effect<A, E, ServicoBanco>,
  ): Effect.Effect<A, E | F, ServicoBanco> =>
    acesso === null ? Effect.fail(semPermissao()) : operacao(acesso);

  return {
    minhaConfiguracao: autenticada(
      configuracaoContrato.minhaConfiguracao,
    ).handler(({ context, errors }) =>
      rodar(
        Effect.gen(function* () {
          if (!context.papeis.includes("aluno"))
            return yield* recusarComAuditoria(
              errors.SEM_PERMISSAO(),
              registrarAuditoriaMinhaConfiguracao("acesso_negado", context),
            );
          yield* registrarAuditoriaMinhaConfiguracao(
            "leitura_sensivel",
            context,
          );
          return yield* lerMinhaConfiguracao(context);
        }),
      ),
    ),
    cadeia: comSessaoOuChaveApi(configuracaoContrato.cadeia).handler(
      ({ context, input, errors }) => {
        const { credencial } = context;
        const leitura =
          "contexto" in input
            ? input
            : {
                chave: input.chave,
                contexto: {
                  empresaId: credencial.contexto.empresaId,
                  recorte: null,
                  alunoId: input.usuarioId,
                },
              };
        const acesso = autorizarEmpresa(
          credencial,
          "ler",
          leitura.contexto.empresaId,
        );
        return rodar(
          comAcesso(
            acesso,
            () => errors.SEM_PERMISSAO(),
            (autorizado) => lerConfiguracao(autorizado.banco, leitura),
          ),
        );
      },
    ),
    sobrescritas: comSessaoOuChaveApi(
      configuracaoContrato.sobrescritas,
    ).handler(({ context: { credencial }, input, errors }) => {
      const alvo = input.alvo;
      const acesso =
        alvo === null
          ? autorizarEmpresa(credencial, "ler", credencial.contexto.empresaId)
          : alvo.camada === "global"
            ? autorizarGlobal(credencial)
            : autorizarEmpresa(credencial, "ler", alvo.empresaId);
      return rodar(
        comAcesso(
          acesso,
          () => errors.SEM_PERMISSAO(),
          (autorizado) => listarSobrescritas(autorizado.banco, input),
        ),
      );
    }),
    gravarSobrescrita: comSessaoOuChaveApi(
      configuracaoContrato.gravarSobrescrita,
    ).handler(({ context, input, errors }) => {
      const acesso =
        input.alvo.camada === "global"
          ? autorizarGlobal(context.credencial)
          : autorizarEmpresa(
              context.credencial,
              "alterar",
              input.alvo.empresaId,
            );
      return rodar(
        comAcesso(
          acesso,
          () => errors.SEM_PERMISSAO(),
          (autorizado) =>
            gravarSobrescrita(autorizado.banco, input, autorizado.origem),
        ),
      );
    }),
    removerSobrescrita: comSessaoOuChaveApi(
      configuracaoContrato.removerSobrescrita,
    ).handler(({ context, input, errors }) => {
      const { credencial } = context;
      const alvo = "alvo" in input ? input.alvo : null;
      const acesso =
        alvo === null
          ? autorizarEmpresa(
              credencial,
              "alterar",
              credencial.contexto.empresaId,
            )
          : alvo.camada === "global"
            ? autorizarGlobal(credencial)
            : autorizarEmpresa(credencial, "alterar", alvo.empresaId);
      return rodar(
        comAcesso(
          acesso,
          () => errors.SEM_PERMISSAO(),
          (autorizado) => removerSobrescrita(autorizado.banco, input),
        ),
      );
    }),
  };
};
