import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import {
  empresaIdSchema,
  type ClienteContrato,
  type ContextoAutenticado,
  type PacoteContratado,
} from "@mind/contrato";
import { z } from "zod";

import { grupoSchema, type Grupo, type PacoteEsperado } from "./casos";

const cadastroSchema = z.strictObject({
  grupo: grupoSchema,
  empresaId: empresaIdSchema,
  cookie: z
    .string()
    .min(1)
    .regex(/^[^\r\n]+$/),
});
export const sessoesSchema = z.array(cadastroSchema).min(1);
type Cadastro = z.infer<typeof cadastroSchema>;

export interface Sessao {
  readonly cliente: ClienteContrato;
  readonly contexto: ContextoAutenticado;
  readonly grupo: Grupo;
  readonly pacote: PacoteContratado;
}

const prazoRpcMs = 60_000;

export class SessaoInvalida extends Error {
  constructor() {
    super("Sessão não corresponde ao aluno e à empresa declarados.");
  }
}

export const abrirSessao = async (
  origin: URL,
  cadastro: Cadastro,
): Promise<Sessao> => {
  const cliente: ClienteContrato = createORPCClient(
    new RPCLink({
      url: new URL("/rpc", origin),
      headers: { cookie: cadastro.cookie },
      fetch: (requisicao, opcoes) =>
        fetch(requisicao, { ...opcoes, redirect: "error" }),
    }),
  );
  const contexto = await cliente.identidade.sessaoAtual(undefined, {
    signal: AbortSignal.timeout(prazoRpcMs),
  });
  if (
    contexto.empresaId !== cadastro.empresaId ||
    cadastro.empresaId !== empresas[cadastro.grupo] ||
    !contexto.papeis.includes("aluno") ||
    contexto.papeis.includes("admin") ||
    contexto.papeis.includes("plataforma")
  ) {
    throw new SessaoInvalida();
  }
  const { pacote } = await cliente.empresas.configuracao(undefined, {
    signal: AbortSignal.timeout(prazoRpcMs),
  });
  return { cliente, contexto, grupo: cadastro.grupo, pacote };
};

const empresas = {
  "Lumen Energia": "empresa-lumen",
  "Ponte Seguros": "empresa-ponte",
} satisfies Record<Grupo, string>;

export const pacoteConfere = (
  pacote: PacoteContratado,
  esperado: PacoteEsperado,
) => {
  const mesmos = (atual: readonly string[], esperado: readonly string[]) =>
    atual.length === esperado.length &&
    atual.every((id) => esperado.includes(id)) &&
    esperado.every((id) => atual.includes(id));
  return (
    mesmos(pacote.jornadas, esperado.jornadas) &&
    mesmos(pacote.cursos, esperado.cursos)
  );
};
