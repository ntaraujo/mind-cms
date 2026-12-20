import { apiKey, defaultKeyHasher } from "@better-auth/api-key";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { APIError, betterAuth } from "better-auth";
import { admin, organization } from "better-auth/plugins";
import {
  adminAc as papelPlataforma,
  userAc,
} from "better-auth/plugins/admin/access";
import {
  adminAc as papelEmpresa,
  memberAc,
} from "better-auth/plugins/organization/access";
import { and, eq, sql } from "drizzle-orm";
import {
  contextoAutenticadoSchema,
  eventoDominioIdSchema,
  empresaIdSchema,
  type ContextoAutenticado,
  type Perfil,
  type UsuarioId,
  usuarioIdSchema,
  type CadastroAluno,
  type EventoDominio,
  contextoChaveApiSchema,
  chaveApiCriadaSchema,
  chaveApiIdSchema,
  chaveApiSchema,
  escoposChaveSchema,
  membroDaEmpresaSchema,
  type ChaveApi,
  type MembroDaEmpresa,
  senhaMinima,
  senhaMaxima,
  nomeChaveApiMaximo,
  type ContextoChaveApi,
  type EntradaChaveApi,
  type ChaveApiId,
} from "@mind/contrato";
import { drizzle } from "drizzle-orm/node-postgres";
import { Data, Effect } from "effect";
import { Pool } from "pg";

import { eventosSaida } from "../../src/banco/schema";
import type { WorkerEnv } from "../../../../alchemy.run";
import {
  chaveIdentidade,
  membroIdentidade,
  schemaBetterAuth,
  sessaoIdentidade,
  usuarioIdentidade,
} from "./schema";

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
        // O contrato exige o prefixo público não nulo que a UI exibe:
        // prefixo fixo do produto e caracteres iniciais armazenados.
        // Em repouso fica só o hash (disableKeyHashing desligado).
        defaultPrefix: "mind_",
        startingCharactersConfig: { shouldStore: true, charactersLength: 13 },
        requireName: true,
        maximumNameLength: nomeChaveApiMaximo,
        // Sem limite de requisições no estado final nem no mock: o padrão
        // do plugin (10/dia) seria um bloqueio inventado.
        rateLimit: { enabled: false },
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
  readonly perfil: Perfil;
  readonly verComoAluno: boolean;
  readonly sessaoId: string;
  readonly podeVerComoAluno: boolean;
};

const liberarCredenciais = (tx: TransacaoIdentidade) =>
  tx.execute(sql`select set_config('app.identidade_credenciais', 'sim', true)`);

const resolverSessao = async (
  tx: TransacaoIdentidade,
  sessao: {
    readonly user: Pick<
      SessaoBetterAuth["user"],
      "id" | "banned" | "role" | "name" | "email"
    >;
    readonly session: Pick<
      SessaoBetterAuth["session"],
      "id" | "activeOrganizationId" | "verComoAluno"
    >;
  },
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
    perfil: { nome: sessao.user.name, email: sessao.user.email },
    verComoAluno,
    podeVerComoAluno: plataforma || vinculo.papel === "admin",
    sessaoId: sessao.session.id,
  };
};

type ChavePersistida = {
  readonly id: string;
  readonly name: string | null;
  readonly start: string | null;
  readonly createdAt: Date;
  readonly lastRequest: Date | null;
  readonly permissions: Record<string, string[]> | null;
};

/** Metadados públicos da chave: nunca o segredo nem o hash. */
const projetarChave = (chave: ChavePersistida): ChaveApi => {
  if (chave.name === null) throw new Error("Chave de API persistida sem nome");
  if (chave.start === null)
    throw new Error("Chave de API persistida sem caracteres iniciais");
  return chaveApiSchema.parse({
    id: chaveApiIdSchema.parse(chave.id),
    nome: chave.name,
    escopos: escoposChaveSchema.parse(chave.permissions?.["mind"]),
    prefixo: chave.start,
    criadaEm: chave.createdAt.toISOString(),
    ultimoUsoEm:
      chave.lastRequest === null ? null : chave.lastRequest.toISOString(),
  });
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
  const contextoDaEmpresa = async (
    tx: TransacaoIdentidade,
    contexto: ContextoAutenticado,
  ) => {
    await liberarCredenciais(tx);
    await tx.execute(
      sql`select set_config('app.empresa_id', ${contexto.empresaId}, true), set_config('app.usuario_id', ${contexto.usuarioId}, true)`,
    );
  };
  // Contexto restrito das operações de empresa da identidade (gestão de
  // chaves e leitura de membros): sem liberar credenciais, a transação
  // não alcança conta/verificação, usuários de outras empresas nem
  // sessões de terceiros (RLS no banco). A flag própria do módulo separa
  // este contexto das transações de outros módulos, que também definem
  // empresa/usuário.
  const contextoIdentidadeDaEmpresa = async (
    tx: TransacaoIdentidade,
    contexto: ContextoAutenticado,
  ) => {
    await tx.execute(
      sql`select set_config('app.empresa_id', ${contexto.empresaId}, true), set_config('app.usuario_id', ${contexto.usuarioId}, true), set_config('app.identidade_contexto_empresa', 'sim', true)`,
    );
  };
  return {
    sessaoAtual,
    alunoPertenceAMinhaEmpresa: (
      contexto: ContextoAutenticado,
      usuarioId: UsuarioId,
    ) =>
      executar(async (tx) => {
        await contextoDaEmpresa(tx, contexto);
        const [aluno] = await tx
          .select({ banido: usuarioIdentidade.banned })
          .from(membroIdentidade)
          .innerJoin(
            usuarioIdentidade,
            eq(usuarioIdentidade.id, membroIdentidade.userId),
          )
          .where(
            and(
              eq(membroIdentidade.organizationId, contexto.empresaId),
              eq(membroIdentidade.userId, usuarioId),
              eq(membroIdentidade.role, "aluno"),
            ),
          );
        return aluno !== undefined && aluno.banido !== true;
      }),
    cadastrarAluno: (contexto: ContextoAutenticado, entrada: CadastroAluno) =>
      executar(async (tx, auth) => {
        await contextoDaEmpresa(tx, contexto);
        // A rota já autorizou o admin. A API interna não aceita cabeçalhos
        // de usuário nem campos de cargo fornecidos pelo chamador.
        const { user } = await auth.api.createUser({
          body: {
            email: entrada.email,
            name: entrada.nome,
            password: entrada.senha,
          },
        });
        const usuarioId = usuarioIdSchema.parse(user.id);
        const agora = new Date();
        await tx.insert(membroIdentidade).values({
          id: crypto.randomUUID(),
          organizationId: contexto.empresaId,
          userId: usuarioId,
          role: "aluno",
          createdAt: agora,
        });
        const evento = {
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "usuario.criado",
          versao: 1,
          empresa: contexto.empresaId,
          ocorridoEm: agora.toISOString(),
          payload: { usuarioId },
        } satisfies EventoDominio;
        await tx.insert(eventosSaida).values({
          id: evento.id,
          tipo: evento.tipo,
          versao: evento.versao,
          empresaId: evento.empresa,
          ocorridoEm: evento.ocorridoEm,
          payload: evento.payload,
        });
        return { usuarioId, evento };
      }),
    removerTitular: (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
      executar(async (tx) => {
        await contextoDaEmpresa(tx, contexto);
        const [titular] = await tx
          .select({ id: usuarioIdentidade.id })
          .from(usuarioIdentidade)
          .where(eq(usuarioIdentidade.id, usuarioId))
          .for("update");
        if (titular === undefined) return [];
        // A regra RLS de membro próprio permite localizar só os vínculos do
        // titular. A conta global é bloqueada antes de descobrir as empresas.
        await tx.execute(
          sql`select set_config('app.usuario_id', ${usuarioId}, true)`,
        );
        const vinculos = await tx
          .select({ empresaId: membroIdentidade.organizationId })
          .from(membroIdentidade)
          .where(eq(membroIdentidade.userId, usuarioId));
        // FKs apagam todas as sessões, credenciais, convites do titular e vínculos.
        await tx
          .delete(usuarioIdentidade)
          .where(eq(usuarioIdentidade.id, usuarioId));
        const ocorridoEm = new Date().toISOString();
        const eventos: EventoDominio[] = [];
        for (const vinculo of vinculos) {
          const evento = {
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "usuario.removido",
            versao: 1,
            empresa: empresaIdSchema.parse(vinculo.empresaId),
            ocorridoEm,
            payload: { usuarioId },
          } satisfies EventoDominio;
          await tx.execute(
            sql`select set_config('app.empresa_id', ${evento.empresa}, true)`,
          );
          await tx.insert(eventosSaida).values({
            id: evento.id,
            tipo: evento.tipo,
            versao: evento.versao,
            empresaId: evento.empresa,
            ocorridoEm,
            payload: evento.payload,
          });
          eventos.push(evento);
        }
        return eventos;
      }),
    verificarChave: (chave: string) =>
      executar(async (tx, auth): Promise<ContextoChaveApi | null> => {
        const hash = await defaultKeyHasher(chave);
        await tx.execute(
          sql`select set_config('app.identidade_chave_hash', ${hash}, true)`,
        );
        // Fixa a linha até o commit: uma revogação concorrente não pode
        // transformar chave ausente em erro interno genérico do plugin.
        const [existente] = await tx
          .select({ id: chaveIdentidade.id })
          .from(chaveIdentidade)
          .where(eq(chaveIdentidade.key, hash))
          .for("update");
        if (existente === undefined) {
          return null;
        }
        const resposta = await auth.api.verifyApiKey({ body: { key: chave } });
        if (!resposta.valid || resposta.key === null) {
          if (resposta.error?.code === "INVALID_API_KEY") {
            throw new ErroIdentidade({ causa: resposta.error });
          }
          return null;
        }
        return contextoChaveApiSchema.parse({
          empresaId: resposta.key.referenceId,
          chaveApiId: resposta.key.id,
          escopos: resposta.key.permissions?.["mind"],
        });
      }),
    criarChave: (contexto: ContextoAutenticado, entrada: EntradaChaveApi) =>
      executar(async (tx, auth) => {
        await contextoIdentidadeDaEmpresa(tx, contexto);
        const criada = await auth.api.createApiKey({
          body: {
            organizationId: contexto.empresaId,
            userId: contexto.usuarioId,
            name: entrada.nome,
            permissions: { mind: [...entrada.escopos] },
          },
        });
        // O segredo sai só aqui, na emissão; a listagem projeta metadados.
        return chaveApiCriadaSchema.parse({
          ...projetarChave(criada),
          chave: criada.key,
        });
      }),
    listarChaves: (contexto: ContextoAutenticado) =>
      executar(async (tx, auth) => {
        await contextoIdentidadeDaEmpresa(tx, contexto);
        const listagem = await auth.api.listApiKeys({
          headers,
          query: { organizationId: contexto.empresaId },
        });
        return listagem.apiKeys
          .map(projetarChave)
          .sort(
            (a, b) =>
              a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id),
          );
      }),
    revogarChave: (contexto: ContextoAutenticado, id: ChaveApiId) =>
      executar(async (tx, auth) => {
        await contextoIdentidadeDaEmpresa(tx, contexto);
        await auth.api.deleteApiKey({ headers, body: { keyId: id } });
      }),
    listarMembros: (contexto: ContextoAutenticado) =>
      executar(async (tx) => {
        await contextoIdentidadeDaEmpresa(tx, contexto);
        const linhas = await tx
          .select({
            usuarioId: membroIdentidade.userId,
            nome: usuarioIdentidade.name,
            email: usuarioIdentidade.email,
            papel: membroIdentidade.role,
          })
          .from(membroIdentidade)
          .innerJoin(
            usuarioIdentidade,
            eq(usuarioIdentidade.id, membroIdentidade.userId),
          )
          .where(eq(membroIdentidade.organizationId, contexto.empresaId))
          .orderBy(membroIdentidade.createdAt, membroIdentidade.id);
        const membros: MembroDaEmpresa[] = linhas.map((linha) =>
          membroDaEmpresaSchema.parse({
            usuarioId: linha.usuarioId,
            nome: linha.nome,
            email: linha.email,
            papeis: [linha.papel],
            // Cargo é do perfil inicial, de outro módulo: aqui é nulo,
            // como o contrato prevê, sem ler tabela alheia.
            cargo: null,
          }),
        );
        // Nome e e-mail de terceiros: leitura sensível auditada na mesma
        // transação, publicada só depois do commit.
        const evento = {
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "auditoria.registro_solicitado",
          versao: 1,
          empresa: contexto.empresaId,
          ocorridoEm: new Date().toISOString(),
          payload: {
            usuarioId: contexto.usuarioId,
            acao: "leitura_sensivel",
            recurso: "identidade.membrosDaEmpresa",
          },
        } satisfies EventoDominio;
        await tx.insert(eventosSaida).values({
          id: evento.id,
          tipo: evento.tipo,
          versao: evento.versao,
          empresaId: evento.empresa,
          ocorridoEm: evento.ocorridoEm,
          payload: evento.payload,
        });
        return { membros, evento };
      }),
    entrar: (body: { readonly email: string; readonly password: string }) =>
      executar(async (tx, auth) => {
        await liberarCredenciais(tx);
        const resposta = await auth.api.signInEmail({
          headers,
          body,
          returnHeaders: true,
        });
        const [sessao] = await tx
          .select({
            id: sessaoIdentidade.id,
            activeOrganizationId: sessaoIdentidade.activeOrganizationId,
            verComoAluno: sessaoIdentidade.verComoAluno,
          })
          .from(sessaoIdentidade)
          .where(eq(sessaoIdentidade.token, resposta.response.token))
          .limit(1);
        if (sessao === undefined) {
          throw new Error("Sessão criada pelo Better Auth não encontrada");
        }
        const resolvida = await resolverSessao(tx, {
          user: resposta.response.user,
          session: sessao,
        });
        if (resolvida === null) {
          throw APIError.fromStatus("FORBIDDEN", {
            message: "Usuário sem acesso a uma empresa",
          });
        }
        return {
          cookies: resposta.headers.getSetCookie(),
          sessao: resolvida.contexto,
        };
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
