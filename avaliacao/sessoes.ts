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

const idsJornadas = {
  "Flow · Você": "jornada-flow",
  "Focus · Trabalho": "jornada-focus",
  "Mastery · Time": "jornada-mastery",
} satisfies Record<PacoteEsperado[number], string>;

export const jornadasDosCursos = async ({ cliente, pacote }: Sessao) => {
  const concedidos = await Promise.all(
    pacote.cursos.map((cursoId) =>
      cliente.conteudo.curso(
        { cursoId },
        { signal: AbortSignal.timeout(prazoRpcMs) },
      ),
    ),
  );
  return concedidos.map(({ jornada }) => jornada.id);
};

export const pacoteConfere = (
  { jornadas }: PacoteContratado,
  jornadasCursos: Awaited<ReturnType<typeof jornadasDosCursos>>,
  esperado: PacoteEsperado,
) => {
  const ids: readonly string[] = esperado.map(
    (jornada) => idsJornadas[jornada],
  );
  if (
    jornadas.length !== ids.length ||
    !jornadas.every((id) => ids.includes(id))
  ) {
    return false;
  }
  return jornadasCursos.every((jornada) => ids.includes(jornada));
};
