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
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  gravarSobrescrita,
  lerConfiguracao,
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
  { comSessaoOuChaveApi }: ReturnType<typeof criarDefinidores>,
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

  return {
    ler: comSessaoOuChaveApi(configuracaoContrato.ler).handler(
      ({ context, input, errors }) => {
        const acesso = autorizarEmpresa(
          context.credencial,
          "ler",
          input.contexto.empresaId,
        );
        if (acesso === null) {
          throw errors.SEM_PERMISSAO();
        }
        return rodar(
          lerConfiguracao(
            acesso.banco,
            input.chave,
            input.contexto.recorte,
            input.contexto.alunoId,
          ),
        );
      },
    ),
    gravar: comSessaoOuChaveApi(configuracaoContrato.gravar).handler(
      ({ context, input, errors }) => {
        const acesso =
          input.alvo.camada === "global"
            ? autorizarGlobal(context.credencial)
            : autorizarEmpresa(
                context.credencial,
                "alterar",
                input.alvo.empresaId,
              );
        if (acesso === null) {
          throw errors.SEM_PERMISSAO();
        }
        return rodar(gravarSobrescrita(acesso.banco, input, acesso.origem));
      },
    ),
    remover: comSessaoOuChaveApi(configuracaoContrato.remover).handler(
      ({ context, input, errors }) => {
        const acesso =
          input.alvo.camada === "global"
            ? autorizarGlobal(context.credencial)
            : autorizarEmpresa(
                context.credencial,
                "alterar",
                input.alvo.empresaId,
              );
        if (acesso === null) {
          throw errors.SEM_PERMISSAO();
        }
        return rodar(removerSobrescrita(acesso.banco, input));
      },
    ),
  };
};
