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
  contextoServicoCertificadoSchema,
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
  nomeCertificadoSchema,
  type ContextoChaveApi,
  type ContextoServicoCertificado,
  type EntradaChaveApi,
  type NomeCertificado,
  type ChaveApiId,
} from "@mind/contrato";
import { drizzle } from "drizzle-orm/node-postgres";
import { Data, Effect } from "effect";
import { Pool } from "pg";

import { eventosSaida } from "../../src/banco/schema";
import type { WorkerEnv } from "../../../../alchemy.run";
import {
  chaveIdentidade,
  escopoCadastro,
  escopoExclusao,
  membroIdentidade,
  schemaBetterAuth,
  sessaoIdentidade,
  usuarioIdentidade,
} from "./schema";

export class ErroIdentidade extends Data.TaggedError("ErroIdentidade")<{
  readonly causa: unknown;
}> {}

export class EntregaRedefinicaoIndisponivel extends Data.TaggedError(
  "EntregaRedefinicaoIndisponivel",
) {}

export interface EntregaRedefinicaoSenha {
  enviar(entrada: {
    readonly email: string;
    readonly link: string;
  }): Promise<void>;
}

export interface RegistroPedidoRedefinicaoSenha {
  registrar(email: string): Promise<void>;
}

export type ConfiguracaoEntregaRedefinicao =
  | { readonly situacao: "indisponivel" }
  | {
      readonly situacao: "disponivel";
      readonly registro: RegistroPedidoRedefinicaoSenha;
    };

type TransacaoIdentidade = Parameters<
  Parameters<ReturnType<typeof drizzle>["transaction"]>[0]
>[0];

export type HashSenhaRemoto = Pick<
  ReturnType<WorkerEnv["HASH_SENHA"]["getByName"]>,
  "gerarHash" | "verificarHash"
>;

export type ContextoTransacaoIdentidade =
  | { readonly tipo: "credenciais" }
  | { readonly tipo: "empresa"; readonly contexto: ContextoAutenticado }
  | {
      readonly tipo: "cadastro-aluno";
      readonly contexto: ContextoAutenticado;
      readonly usuarioId: UsuarioId;
    }
  | {
      readonly tipo: "exclusao-titular";
      readonly contexto: ContextoAutenticado;
      readonly usuarioId: UsuarioId;
    }
  | { readonly tipo: "chave-api"; readonly hash: string }
  | {
      readonly tipo: "servico-certificado";
      readonly contexto: ContextoServicoCertificado;
    };

const criarBetterAuth = (
  tx: TransacaoIdentidade,
  origem: string,
  segredo: string,
  hashSenha: HashSenhaRemoto,
  contexto: ContextoTransacaoIdentidade,
  redefinicao:
    | { readonly tipo: "nao_solicitada" }
    | {
        readonly tipo: "solicitada";
        readonly receber: (entrada: {
          readonly email: string;
          readonly token: string;
        }) => void;
      },
) =>
  betterAuth({
    baseURL: origem,
    secret: segredo,
    database: drizzleAdapter(tx, { provider: "pg", schema: schemaBetterAuth }),
    ...(contexto.tipo === "cadastro-aluno" && {
      advanced: {
        database: {
          generateId: ({ model }) =>
            model === "user" ? contexto.usuarioId : crypto.randomUUID(),
        },
      },
    }),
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
      ...(redefinicao.tipo === "solicitada" && {
        sendResetPassword: async ({ user, token }) => {
          redefinicao.receber({ email: user.email, token });
        },
      }),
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
        schema: {
          member: {
            additionalFields: {
              // Nome do vínculo só para a leitura interna de certificado:
              // nunca é entrada nem saída do Better Auth.
              // Sem fieldName: o adaptador Drizzle resolve a chave
              // nomeCertificado na propriedade da tabela (coluna
              // nome_certificado); fieldName com o nome da coluna
              // gera SCHEMA_MISMATCH no Better Auth.
              nomeCertificado: {
                type: "string",
                required: false,
                input: false,
                returned: false,
              },
            },
          },
        },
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

const aplicarContextoIdentidade = async (
  tx: TransacaoIdentidade,
  contexto: ContextoTransacaoIdentidade,
) => {
  switch (contexto.tipo) {
    case "credenciais":
      await tx.execute(
        sql`select set_config('app.identidade_credenciais', 'sim', true), set_config('app.identidade_contexto_empresa', '', true)`,
      );
      return;
    case "empresa":
    case "cadastro-aluno": {
      const escopo =
        contexto.tipo === "cadastro-aluno"
          ? `${escopoCadastro}${contexto.usuarioId}`
          : "";
      await tx.execute(
        sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${contexto.contexto.empresaId}, true), set_config('app.usuario_id', ${contexto.contexto.usuarioId}, true), set_config('app.identidade_contexto_empresa', 'sim', true), set_config('app.identidade_chave_hash', '', true)`,
      );
      return;
    }
    case "exclusao-titular":
      await tx.execute(
        sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', ${`${escopoExclusao}${contexto.usuarioId}`}, true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', ${contexto.contexto.usuarioId}, true), set_config('app.identidade_contexto_empresa', '', true), set_config('app.identidade_chave_hash', '', true)`,
      );
      return;
    case "chave-api":
      await tx.execute(
        sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', '', true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true), set_config('app.identidade_chave_hash', ${contexto.hash}, true), set_config('app.identidade_contexto_empresa', '', true)`,
      );
      return;
    case "servico-certificado": {
      // Só app.escopo, sem variável nova: o comprimento (pontos de
      // código, como length() no PostgreSQL) fixa onde a empresa
      // termina, então pares com ":" nos IDs não colidem.
      const { empresaId, usuarioId } = contexto.contexto.alvo;
      const escopo = `identidade-servico:eventos-ao-vivo:${[...empresaId].length}:${empresaId}:${usuarioId}`;
      await tx.execute(
        sql`select set_config('app.identidade_credenciais', '', true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true), set_config('app.identidade_chave_hash', '', true), set_config('app.escopo', ${escopo}, true), set_config('app.identidade_contexto_empresa', '', true)`,
      );
      return;
    }
  }
};

export const transacaoIdentidade = <A>(
  url: string,
  contexto: ContextoTransacaoIdentidade,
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
        try: () =>
          drizzle({ client }).transaction(async (tx) => {
            await aplicarContextoIdentidade(tx, contexto);
            return corpo(tx);
          }),
        catch: (causa) => new ErroIdentidade({ causa }),
      }),
    (client) => Effect.promise(() => client.end()),
  );

/**
 * Porta interna de nome para certificado: só a composição do Worker chama,
 * sem rota pública HTTP e sem fabricar sessão. Lê só o nome gravado no
 * vínculo do aluno; vínculo ausente/revogado, de outra empresa ou sem
 * nome é `sem_vinculo`, e falha de forma/banco é `ErroIdentidade` com
 * a causa.
 */
export const criarLeituraNomeCertificado =
  (url: string) =>
  (
    entrada: ContextoServicoCertificado,
  ): Effect.Effect<NomeCertificado, ErroIdentidade> =>
    Effect.try({
      try: () => contextoServicoCertificadoSchema.parse(entrada),
      catch: (causa) => new ErroIdentidade({ causa }),
    }).pipe(
      Effect.flatMap((contexto) =>
        transacaoIdentidade(
          url,
          { tipo: "servico-certificado", contexto },
          async (tx) => {
            const [linha] = await tx
              .select({ nome: membroIdentidade.nomeCertificado })
              .from(membroIdentidade)
              .where(
                and(
                  eq(membroIdentidade.organizationId, contexto.alvo.empresaId),
                  eq(membroIdentidade.userId, contexto.alvo.usuarioId),
                  eq(membroIdentidade.role, "aluno"),
                ),
              );
            return nomeCertificadoSchema.parse(
              linha === undefined || linha.nome === null
                ? { situacao: "sem_vinculo" }
                : { situacao: "confirmado", nome: linha.nome },
            );
          },
        ),
      ),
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

export const criarRedefinicaoSenha = (
  url: string,
  origem: string,
  segredo: string,
  hashSenha: HashSenhaRemoto,
  headers: Headers,
  configuracao: ConfiguracaoEntregaRedefinicao,
) => ({
  pedirRedefinicaoSenha: (email: string) =>
    Effect.gen(function* () {
      if (configuracao.situacao === "indisponivel") {
        return yield* Effect.fail(new EntregaRedefinicaoIndisponivel());
      }
      return yield* Effect.tryPromise({
        try: () => configuracao.registro.registrar(email),
        catch: (causa) => new ErroIdentidade({ causa }),
      });
    }),
  processarPedidoRedefinicaoSenha: (
    email: string,
    entrega: EntregaRedefinicaoSenha,
  ) =>
    transacaoIdentidade(url, { tipo: "credenciais" }, async (tx) => {
      const entregas: { email: string; token: string }[] = [];
      const auth = criarBetterAuth(
        tx,
        origem,
        segredo,
        hashSenha,
        { tipo: "credenciais" },
        {
          tipo: "solicitada",
          receber: (entrada) => {
            entregas.push(entrada);
          },
        },
      );
      await auth.api.requestPasswordReset({ headers, body: { email } });
      return entregas;
    }).pipe(
      Effect.flatMap((entregas) =>
        Effect.tryPromise({
          try: async () => {
            for (const pendente of entregas) {
              const link = new URL("/entrar", origem);
              link.searchParams.set("redefinir", "sim");
              link.hash = new URLSearchParams({
                token: pendente.token,
              }).toString();
              await entrega.enviar({
                email: pendente.email,
                link: link.toString(),
              });
            }
          },
          catch: (causa) => new ErroIdentidade({ causa }),
        }),
      ),
    ),
  redefinirSenha: (entrada: {
    readonly token: string;
    readonly novaSenha: string;
  }) =>
    transacaoIdentidade(url, { tipo: "credenciais" }, async (tx) => {
      const auth = criarBetterAuth(
        tx,
        origem,
        segredo,
        hashSenha,
        {
          tipo: "credenciais",
        },
        { tipo: "nao_solicitada" },
      );
      await auth.api.resetPassword({
        headers,
        body: { token: entrada.token, newPassword: entrada.novaSenha },
      });
      return null;
    }),
});

export const criarOperacoesIdentidade = (
  url: string,
  origem: string,
  segredo: string,
  hashSenha: HashSenhaRemoto,
  headers: Headers,
) => {
  const executar = <A>(
    contexto: ContextoTransacaoIdentidade,
    operacao: (
      tx: TransacaoIdentidade,
      auth: ReturnType<typeof criarBetterAuth>,
    ) => Promise<A>,
  ) =>
    transacaoIdentidade(url, contexto, (tx) =>
      operacao(
        tx,
        criarBetterAuth(tx, origem, segredo, hashSenha, contexto, {
          tipo: "nao_solicitada",
        }),
      ),
    );
  const sessaoAtual = () =>
    executar({ tipo: "credenciais" }, async (tx, auth) => {
      const sessao = await auth.api.getSession({ headers });
      if (sessao === null) {
        return null;
      }
      return resolverSessao(tx, sessao);
    });
  return {
    sessaoAtual,
    nomeParaCertificado: criarLeituraNomeCertificado(url),
    alunoPertenceAMinhaEmpresa: (
      contexto: ContextoAutenticado,
      usuarioId: UsuarioId,
    ) =>
      executar({ tipo: "empresa", contexto }, async (tx) => {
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
    cadastrarAluno: (contexto: ContextoAutenticado, entrada: CadastroAluno) => {
      const usuarioId = usuarioIdSchema.parse(crypto.randomUUID());
      return executar(
        { tipo: "cadastro-aluno", contexto, usuarioId },
        async (tx, auth) => {
          // A rota já autorizou o admin. A API interna não aceita cabeçalhos
          // de usuário nem campos de cargo fornecidos pelo chamador.
          await auth.api.createUser({
            body: {
              email: entrada.email,
              name: entrada.nome,
              password: entrada.senha,
            },
          });
          const agora = new Date();
          await tx.insert(membroIdentidade).values({
            id: crypto.randomUUID(),
            organizationId: contexto.empresaId,
            userId: usuarioId,
            role: "aluno",
            nomeCertificado: entrada.nome,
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
        },
      );
    },
    removerTitular: (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
      transacaoIdentidade(
        url,
        { tipo: "exclusao-titular", contexto, usuarioId },
        async (tx) => {
          const vinculos = await tx
            .select({ empresaId: membroIdentidade.organizationId })
            .from(membroIdentidade)
            .where(eq(membroIdentidade.userId, usuarioId));
          // FKs apagam todas as sessões, credenciais, convites do titular e vínculos.
          const [removido] = await tx
            .delete(usuarioIdentidade)
            .where(eq(usuarioIdentidade.id, usuarioId))
            .returning({ id: usuarioIdentidade.id });
          if (removido === undefined) return [];
          await tx.execute(sql`select set_config('app.escopo', '', true)`);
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
        },
      ),
    verificarChave: (chave: string) =>
      Effect.tryPromise({
        try: () => defaultKeyHasher(chave),
        catch: (causa) => new ErroIdentidade({ causa }),
      }).pipe(
        Effect.flatMap((hash) =>
          executar(
            { tipo: "chave-api", hash },
            async (tx, auth): Promise<ContextoChaveApi | null> => {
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
              const resposta = await auth.api.verifyApiKey({
                body: { key: chave },
              });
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
            },
          ),
        ),
      ),
    criarChave: (contexto: ContextoAutenticado, entrada: EntradaChaveApi) =>
      executar({ tipo: "empresa", contexto }, async (_tx, auth) => {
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
      executar({ tipo: "empresa", contexto }, async (_tx, auth) => {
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
      executar({ tipo: "empresa", contexto }, async (_tx, auth) => {
        await auth.api.deleteApiKey({ headers, body: { keyId: id } });
      }),
    listarMembros: (contexto: ContextoAutenticado) =>
      executar({ tipo: "empresa", contexto }, async (tx) => {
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
      executar({ tipo: "credenciais" }, async (tx, auth) => {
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
      executar({ tipo: "credenciais" }, async (_tx, auth) => {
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
      executar({ tipo: "credenciais" }, async (_tx, auth) => {
        const resposta = await auth.api.changePassword({
          headers,
          body: { ...body, revokeOtherSessions: true },
          returnHeaders: true,
        });
        return resposta.headers.getSetCookie();
      }),
    marcarModoAluno: (sessaoId: string, ativo: boolean) =>
      executar({ tipo: "credenciais" }, async (tx) => {
        await tx
          .update(sessaoIdentidade)
          .set({ verComoAluno: ativo })
          .where(eq(sessaoIdentidade.id, sessaoId));
      }),
  };
};
