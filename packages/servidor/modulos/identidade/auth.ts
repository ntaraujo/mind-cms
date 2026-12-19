import { apiKey } from "@better-auth/api-key";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { admin, organization } from "better-auth/plugins";
import {
  adminAc as papelPlataforma,
  userAc,
} from "better-auth/plugins/admin/access";
import {
  adminAc as papelEmpresa,
  memberAc,
} from "better-auth/plugins/organization/access";
import { eq, sql } from "drizzle-orm";
import {
  contextoAutenticadoSchema,
  type ContextoAutenticado,
} from "@mind/contrato";
import { drizzle } from "drizzle-orm/node-postgres";
import { Data, Effect } from "effect";
import { Pool } from "pg";

import type { WorkerEnv } from "../../../../alchemy.run";
import { membroIdentidade, schemaBetterAuth, sessaoIdentidade } from "./schema";

export class ErroIdentidade extends Data.TaggedError("ErroIdentidade")<{
  readonly causa: unknown;
}> {}

type TransacaoIdentidade = Parameters<
  Parameters<ReturnType<typeof drizzle>["transaction"]>[0]
>[0];

export type HashSenhaRemoto = Pick<
  ReturnType<WorkerEnv["HASH_SENHA"]["getByName"]>,
  "gerarHash" | "verificarHash"
>;

export const senhaMinima = 8;
export const senhaMaxima = 128;

const criarBetterAuth = (
  tx: TransacaoIdentidade,
  origem: string,
  segredo: string,
  hashSenha: HashSenhaRemoto,
) =>
  betterAuth({
    baseURL: origem,
    secret: segredo,
    database: drizzleAdapter(tx, { provider: "pg", schema: schemaBetterAuth }),
    logger: { disabled: true },
    telemetry: { enabled: false },
    session: {
      cookieCache: { enabled: false },
      disableSessionRefresh: true,
      additionalFields: {
        verComoAluno: {
          type: "boolean",
          required: true,
          input: false,
          defaultValue: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: senhaMinima,
      maxPasswordLength: senhaMaxima,
      password: {
        hash: async (senha) => {
          const { sal, hash } = await hashSenha.gerarHash(senha);
          return `${sal}:${hash}`;
        },
        verify: async ({ password, hash }) => {
          const [sal, derivacao, excedente] = hash.split(":");
          if (
            sal === undefined ||
            derivacao === undefined ||
            excedente !== undefined
          ) {
            throw new Error("Formato inválido do hash de senha armazenado");
          }
          return hashSenha.verificarHash(password, sal, derivacao);
        },
      },
    },
    plugins: [
      admin({
        defaultRole: "usuario",
        adminRoles: ["plataforma"],
        roles: { usuario: userAc, plataforma: papelPlataforma },
      }),
      organization({
        allowUserToCreateOrganization: false,
        roles: { aluno: memberAc, admin: papelEmpresa },
        creatorRole: "admin",
      }),
      apiKey({
        references: "organization",
        startingCharactersConfig: { shouldStore: false },
        deferUpdates: false,
      }),
    ],
  });

export const transacaoIdentidade = <A>(
  url: string,
  corpo: (tx: TransacaoIdentidade) => Promise<A>,
) =>
  Effect.acquireUseRelease(
    Effect.sync(
      () =>
        new Pool({
          connectionString: url,
          max: 1,
          connectionTimeoutMillis: 5_000,
          statement_timeout: 5_000,
        }),
    ),
    (client) =>
      Effect.tryPromise({
        try: () => drizzle({ client }).transaction(corpo),
        catch: (causa) => new ErroIdentidade({ causa }),
      }),
    (client) => Effect.promise(() => client.end()),
  );

type SessaoBetterAuth = NonNullable<
  Awaited<ReturnType<ReturnType<typeof criarBetterAuth>["api"]["getSession"]>>
>;
type SessaoValidada = {
  readonly contexto: ContextoAutenticado;
  readonly verComoAluno: boolean;
  readonly sessaoId: string;
};

const liberarCredenciais = (tx: TransacaoIdentidade) =>
  tx.execute(sql`select set_config('app.identidade_credenciais', 'sim', true)`);

const resolverSessao = async (
  tx: TransacaoIdentidade,
  sessao: SessaoBetterAuth,
): Promise<SessaoValidada | null> => {
  if (sessao.user.banned === true) {
    return null;
  }
  await tx.execute(
    sql`select set_config('app.usuario_id', ${sessao.user.id}, true)`,
  );
  const vinculos = await tx
    .select({
      empresaId: membroIdentidade.organizationId,
      papel: membroIdentidade.role,
    })
    .from(membroIdentidade)
    .where(eq(membroIdentidade.userId, sessao.user.id))
    .orderBy(membroIdentidade.createdAt, membroIdentidade.id);
  const vinculo = sessao.session.activeOrganizationId
    ? vinculos.find(
        ({ empresaId }) => empresaId === sessao.session.activeOrganizationId,
      )
    : vinculos[0];
  if (vinculo === undefined) {
    return null;
  }
  const plataforma = sessao.user.role === "plataforma";
  const verComoAluno =
    sessao.session.verComoAluno && (plataforma || vinculo.papel === "admin");
  return {
    contexto: contextoAutenticadoSchema.parse({
      usuarioId: sessao.user.id,
      empresaId: vinculo.empresaId,
      papeis: verComoAluno
        ? ["aluno"]
        : plataforma
          ? ["plataforma", vinculo.papel]
          : [vinculo.papel],
    }),
    verComoAluno,
    sessaoId: sessao.session.id,
  };
};

export const criarOperacoesIdentidade = (
  url: string,
  origem: string,
  segredo: string,
  hashSenha: HashSenhaRemoto,
  headers: Headers,
) => {
  const executar = <A>(
    operacao: (
      tx: TransacaoIdentidade,
      auth: ReturnType<typeof criarBetterAuth>,
    ) => Promise<A>,
  ) =>
    transacaoIdentidade(url, (tx) =>
      operacao(tx, criarBetterAuth(tx, origem, segredo, hashSenha)),
    );
  const sessaoAtual = () =>
    executar(async (tx, auth) => {
      await liberarCredenciais(tx);
      const sessao = await auth.api.getSession({ headers });
      if (sessao === null) {
        return null;
      }
      return resolverSessao(tx, sessao);
    });
  return {
    sessaoAtual,
    entrar: (body: { readonly email: string; readonly password: string }) =>
      executar(async (tx, auth) => {
        await liberarCredenciais(tx);
        const resposta = await auth.api.signInEmail({
          headers,
          body,
          returnHeaders: true,
        });
        return resposta.headers.getSetCookie();
      }),
    sair: () =>
      executar(async (tx, auth) => {
        await liberarCredenciais(tx);
        const resposta = await auth.api.signOut({
          headers,
          returnHeaders: true,
        });
        return resposta.headers.getSetCookie();
      }),
    trocarSenha: (body: {
      readonly currentPassword: string;
      readonly newPassword: string;
    }) =>
      executar(async (tx, auth) => {
        await liberarCredenciais(tx);
        const resposta = await auth.api.changePassword({
          headers,
          body: { ...body, revokeOtherSessions: true },
          returnHeaders: true,
        });
        return resposta.headers.getSetCookie();
      }),
    marcarModoAluno: (sessaoId: string, ativo: boolean) =>
      executar(async (tx) => {
        await liberarCredenciais(tx);
        await tx
          .update(sessaoIdentidade)
          .set({ verComoAluno: ativo })
          .where(eq(sessaoIdentidade.id, sessaoId));
      }),
  };
};
