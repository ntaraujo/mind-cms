import { apiKey, defaultKeyHasher } from "@better-auth/api-key";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { getCookieCache, getSessionCookie } from "better-auth/cookies";
import { admin, organization } from "better-auth/plugins";
import {
  adminAc as papelPlataforma,
  userAc,
} from "better-auth/plugins/admin/access";
import {
  adminAc as papelEmpresa,
  memberAc,
} from "better-auth/plugins/organization/access";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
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
  type EventoDominioId,
  contextoChaveApiSchema,
  chaveApiCriadaSchema,
  chaveApiSchema,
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
import { Data, Effect, Option, Schema } from "effect";
import { Pool } from "pg";

import {
  eventosSaida,
  obrigacoesEvento,
  coordenacoes,
} from "../../src/banco/schema";
import {
  coordenarPublicacao,
  obrigacoesDaSaida,
  type Despertador,
} from "../../src/agendamentos/coordenacao";
import {
  FalhaPreparacaoPublicacao,
  FalhaRegistroDesfecho,
  FatoParaPublicacao,
} from "../../src/eventos/publicador";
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

export class FormatoHashSenhaInvalido extends Data.TaggedError(
  "FormatoHashSenhaInvalido",
)<{}> {}

export class SessaoCriadaAusente extends Data.TaggedError(
  "SessaoCriadaAusente",
)<{}> {}

export class UsuarioSemEmpresa extends Data.TaggedError("UsuarioSemEmpresa")<{
  readonly usuarioId: string;
}> {}

export class ChaveApiPersistidaIncompleta extends Data.TaggedError(
  "ChaveApiPersistidaIncompleta",
)<{ readonly chaveApiId: string; readonly campo: "nome" | "prefixo" }> {}

export interface EntregaRedefinicaoSenha {
  enviar(entrada: {
    readonly email: string;
    readonly link: string;
  }): Effect.Effect<void, ErroIdentidade>;
}

export interface RegistroPedidoRedefinicaoSenha {
  registrar(email: string): Effect.Effect<void, ErroIdentidade>;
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

export interface OperacoesHashSenha {
  readonly gerarHash: (
    senha: string,
  ) => Effect.Effect<
    { readonly sal: string; readonly hash: string },
    ErroIdentidade
  >;
  readonly verificarHash: (
    senha: string,
    sal: string,
    hash: string,
  ) => Effect.Effect<boolean, ErroIdentidade>;
}

/**
 * Fronteira com o drizzle de node-postgres, que o adaptador do Better Auth
 * exige, e com a API do Better Auth: cada chamada vira Effect na hora, com a
 * falha original como causa.
 */
export const naIdentidade = <A>(chamada: () => PromiseLike<A>) =>
  Effect.tryPromise({
    try: chamada,
    catch: (causa) => new ErroIdentidade({ causa }),
  });

/**
 * Decodifica pela forma do contrato o que vem do banco ou do Better Auth: a
 * forma inválida falha como `ErroIdentidade`, com o erro do Zod como causa.
 */
const decodificar = <A>(
  schema: { readonly parse: (valor: unknown) => A },
  valor: unknown,
) =>
  Effect.try({
    try: () => schema.parse(valor),
    catch: (causa) => new ErroIdentidade({ causa }),
  });

const lerHashArmazenado = (
  armazenado: string,
): Effect.Effect<
  { readonly sal: string; readonly derivacao: string },
  FormatoHashSenhaInvalido
> => {
  const [sal, derivacao, excedente] = armazenado.split(":");
  return sal === undefined || derivacao === undefined || excedente !== undefined
    ? Effect.fail(new FormatoHashSenhaInvalido())
    : Effect.succeed({ sal, derivacao });
};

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

/** Validade do cookie do cache da sessão (Better Auth), em segundos. */
const duracaoCacheSessaoSegundos = 5 * 60;

const criarBetterAuth = (
  tx: TransacaoIdentidade,
  origem: string,
  segredo: string,
  hashSenha: OperacoesHashSenha,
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
      // A sessão conferida fica num cookie assinado por 5 min, com o vínculo
      // com a empresa conferido no banco: nesse prazo, conferir quem é a
      // pessoa não abre conexão (sessaoEmCache). Sair apaga o cookie neste
      // navegador; revogar a sessão em outro aparelho, trocar a senha, banir,
      // remover o vínculo ou trocar o papel passa a valer ali em até 5 min.
      cookieCache: {
        enabled: true,
        maxAge: duracaoCacheSessaoSegundos,
        strategy: "compact",
      },
      disableSessionRefresh: true,
      additionalFields: {
        verComoAluno: {
          type: "boolean",
          required: true,
          input: false,
          defaultValue: false,
        },
        vinculoEmpresaId: { type: "string", required: false, input: false },
        vinculoPapel: { type: "string", required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: senhaMinima,
      maxPasswordLength: senhaMaxima,
      ...(redefinicao.tipo === "solicitada" && {
        sendResetPassword: ({ user, token }) =>
          Effect.runPromise(
            Effect.sync(() => {
              redefinicao.receber({ email: user.email, token });
            }),
          ),
      }),
      password: {
        hash: (senha) =>
          Effect.runPromise(
            hashSenha
              .gerarHash(senha)
              .pipe(Effect.map(({ sal, hash }) => `${sal}:${hash}`)),
          ),
        verify: ({ password, hash }) =>
          Effect.runPromise(
            lerHashArmazenado(hash).pipe(
              Effect.flatMap(({ sal, derivacao }) =>
                hashSenha.verificarHash(password, sal, derivacao),
              ),
            ),
          ),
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

const aplicarContextoIdentidade = (
  tx: TransacaoIdentidade,
  contexto: ContextoTransacaoIdentidade,
) => {
  switch (contexto.tipo) {
    case "credenciais":
      return naIdentidade(() =>
        tx.execute(
          sql`select set_config('app.identidade_credenciais', 'sim', true), set_config('app.identidade_contexto_empresa', '', true)`,
        ),
      );
    case "empresa":
    case "cadastro-aluno": {
      const escopo =
        contexto.tipo === "cadastro-aluno"
          ? `${escopoCadastro}${contexto.usuarioId}`
          : "";
      return naIdentidade(() =>
        tx.execute(
          sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${contexto.contexto.empresaId}, true), set_config('app.usuario_id', ${contexto.contexto.usuarioId}, true), set_config('app.identidade_contexto_empresa', 'sim', true), set_config('app.identidade_chave_hash', '', true)`,
        ),
      );
    }
    case "exclusao-titular":
      return naIdentidade(() =>
        tx.execute(
          sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', ${`${escopoExclusao}${contexto.usuarioId}`}, true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', ${contexto.contexto.usuarioId}, true), set_config('app.identidade_contexto_empresa', '', true), set_config('app.identidade_chave_hash', '', true)`,
        ),
      );
    case "chave-api":
      return naIdentidade(() =>
        tx.execute(
          sql`select set_config('app.identidade_credenciais', '', true), set_config('app.escopo', '', true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true), set_config('app.identidade_chave_hash', ${contexto.hash}, true), set_config('app.identidade_contexto_empresa', '', true)`,
        ),
      );
    case "servico-certificado": {
      // Só app.escopo, sem variável nova: o comprimento (pontos de
      // código, como length() no PostgreSQL) fixa onde a empresa
      // termina, então pares com ":" nos IDs não colidem.
      const { empresaId, usuarioId } = contexto.contexto.alvo;
      const escopo = `identidade-servico:eventos-ao-vivo:${[...empresaId].length}:${empresaId}:${usuarioId}`;
      return naIdentidade(() =>
        tx.execute(
          sql`select set_config('app.identidade_credenciais', '', true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true), set_config('app.identidade_chave_hash', '', true), set_config('app.escopo', ${escopo}, true), set_config('app.identidade_contexto_empresa', '', true)`,
        ),
      );
    }
  }
};

/**
 * Abre a transação do drizzle de node-postgres: o `run` que o drizzle exige
 * é só a ponte para o efeito do corpo. A falha do corpo desfaz a transação e
 * chega aqui como causa de `ErroIdentidade` (ou como o próprio
 * `ErroIdentidade`, sem embrulhar duas vezes).
 */
const transacaoIdentidadeSemContexto = <A, E>(
  url: string,
  corpo: (tx: TransacaoIdentidade) => Effect.Effect<A, E>,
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
          drizzle({ client }).transaction((tx) => Effect.runPromise(corpo(tx))),
        catch: (causa) =>
          causa instanceof ErroIdentidade
            ? causa
            : new ErroIdentidade({ causa }),
      }),
    (client) => Effect.promise(() => client.end()),
  );

export const transacaoIdentidade = <A, E>(
  url: string,
  contexto: ContextoTransacaoIdentidade,
  corpo: (tx: TransacaoIdentidade) => Effect.Effect<A, E>,
) =>
  transacaoIdentidadeSemContexto(url, (tx) =>
    aplicarContextoIdentidade(tx, contexto).pipe(
      Effect.andThen(() => corpo(tx)),
    ),
  );

const aplicarEmpresaEvento = (tx: TransacaoIdentidade, empresa: string) =>
  naIdentidade(() =>
    tx.execute(sql`select set_config('app.empresa_id', ${empresa}, true)`),
  );

class EventoIdentidadeNaoAtualizado extends Data.TaggedError(
  "EventoIdentidadeNaoAtualizado",
)<{}> {}

class DisputaPreparacaoIdentidade extends Data.TaggedError(
  "DisputaPreparacaoIdentidade",
)<{ readonly eventoId: EventoDominioId }> {}

const inserirFatoIdentidade = (
  tx: TransacaoIdentidade,
  url: string,
  evento: Extract<
    EventoDominio,
    {
      tipo:
        "usuario.criado" | "usuario.removido" | "auditoria.registro_solicitado";
    }
  >,
) =>
  Effect.gen(function* () {
    const empresa = evento.empresa;
    const tentativaPublicacaoId = crypto.randomUUID();
    const tentativaPublicacaoCriadaEm = new Date().toISOString();
    const fato = new FatoParaPublicacao(evento, (eventoId) => ({
      tentativaPublicacaoId,
      preparar: (expiraEm) =>
        transacaoIdentidadeSemContexto(url, (preparacaoTx) =>
          Effect.gen(function* () {
            yield* aplicarEmpresaEvento(preparacaoTx, empresa);
            const atualizados = yield* naIdentidade(() =>
              preparacaoTx
                .update(eventosSaida)
                .set({ tentativaPublicacaoExpiraEm: expiraEm })
                .where(
                  and(
                    eq(eventosSaida.id, eventoId),
                    eq(eventosSaida.empresaId, empresa),
                    eq(
                      eventosSaida.tentativaPublicacaoId,
                      tentativaPublicacaoId,
                    ),
                    isNull(eventosSaida.desfechoPublicacao),
                    isNull(eventosSaida.tentativaPublicacaoExpiraEm),
                  ),
                )
                .returning({ id: eventosSaida.id }),
            );
            if (atualizados.length !== 1) {
              const [atual] = yield* naIdentidade(() =>
                preparacaoTx
                  .select({ desfecho: eventosSaida.desfechoPublicacao })
                  .from(eventosSaida)
                  .where(
                    and(
                      eq(eventosSaida.id, eventoId),
                      eq(eventosSaida.empresaId, empresa),
                    ),
                  ),
              );
              if (atual !== undefined && atual.desfecho === "aceita") {
                return "aceita" as const;
              }
              return yield* new DisputaPreparacaoIdentidade({ eventoId });
            }
            return "preparada" as const;
          }),
        ).pipe(
          Effect.mapError((causa) => new FalhaPreparacaoPublicacao({ causa })),
        ),
      registrarDesfecho: ({ etapa, desfecho }) =>
        transacaoIdentidadeSemContexto(url, (registroTx) =>
          Effect.gen(function* () {
            yield* aplicarEmpresaEvento(registroTx, empresa);
            const atualizados = yield* naIdentidade(() =>
              registroTx
                .update(eventosSaida)
                .set({ desfechoPublicacao: desfecho })
                .where(
                  and(
                    eq(eventosSaida.id, eventoId),
                    eq(eventosSaida.empresaId, empresa),
                    eq(
                      eventosSaida.tentativaPublicacaoId,
                      tentativaPublicacaoId,
                    ),
                    isNull(eventosSaida.desfechoPublicacao),
                    etapa === "preparacao"
                      ? isNull(eventosSaida.tentativaPublicacaoExpiraEm)
                      : isNotNull(eventosSaida.tentativaPublicacaoExpiraEm),
                  ),
                )
                .returning({ id: eventosSaida.id }),
            );
            if (atualizados.length !== 1) {
              return yield* new EventoIdentidadeNaoAtualizado();
            }
            yield* naIdentidade(() =>
              registroTx
                .update(coordenacoes)
                .set({ estado: desfecho === "aceita" ? "concluida" : desfecho })
                .where(eq(coordenacoes.geracao, tentativaPublicacaoId)),
            );
          }),
        ).pipe(
          Effect.mapError((causa) => new FalhaRegistroDesfecho({ causa })),
        ),
    }));
    const persistido = fato.evento;
    yield* naIdentidade(() =>
      tx.insert(eventosSaida).values({
        id: persistido.id,
        tipo: persistido.tipo,
        versao: persistido.versao,
        empresaId: persistido.empresa,
        ocorridoEm: persistido.ocorridoEm,
        payload: persistido.payload,
        tentativaPublicacaoId,
        tentativaPublicacaoCriadaEm,
      }),
    );
    const obrigacoes = obrigacoesDaSaida(persistido);
    if (obrigacoes.length > 0)
      yield* naIdentidade(() => tx.insert(obrigacoesEvento).values(obrigacoes));
    return fato;
  });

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
          (tx) =>
            naIdentidade(() =>
              tx
                .select({ nome: membroIdentidade.nomeCertificado })
                .from(membroIdentidade)
                .where(
                  and(
                    eq(
                      membroIdentidade.organizationId,
                      contexto.alvo.empresaId,
                    ),
                    eq(membroIdentidade.userId, contexto.alvo.usuarioId),
                    eq(membroIdentidade.role, "aluno"),
                  ),
                ),
            ).pipe(
              Effect.flatMap(([linha]) =>
                decodificar(
                  nomeCertificadoSchema,
                  linha === undefined || linha.nome === null
                    ? { situacao: "sem_vinculo" }
                    : { situacao: "confirmado", nome: linha.nome },
                ),
              ),
            ),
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

type UsuarioDaSessao = Pick<
  SessaoBetterAuth["user"],
  "id" | "banned" | "role" | "name" | "email"
>;

/** O vínculo com a empresa que a sessão usa: empresa e papel nela. */
type VinculoSessao = {
  readonly empresaId: string;
  readonly papel: "aluno" | "admin";
};

/**
 * Lê no banco o vínculo da pessoa: o da empresa ativa, se houver, senão o
 * mais antigo. Usuário banido ou sem vínculo não tem sessão válida.
 */
const lerVinculo = (
  tx: TransacaoIdentidade,
  sessao: {
    readonly user: UsuarioDaSessao;
    readonly session: Pick<SessaoBetterAuth["session"], "activeOrganizationId">;
  },
): Effect.Effect<VinculoSessao | null, ErroIdentidade> =>
  Effect.gen(function* () {
    if (sessao.user.banned === true) {
      return null;
    }
    yield* naIdentidade(() =>
      tx.execute(
        sql`select set_config('app.usuario_id', ${sessao.user.id}, true)`,
      ),
    );
    const empresaAtiva = sessao.session.activeOrganizationId;
    const [vinculo] = yield* naIdentidade(() =>
      tx
        .select({
          empresaId: membroIdentidade.organizationId,
          papel: membroIdentidade.role,
        })
        .from(membroIdentidade)
        .where(
          and(
            eq(membroIdentidade.userId, sessao.user.id),
            empresaAtiva
              ? eq(membroIdentidade.organizationId, empresaAtiva)
              : undefined,
          ),
        )
        .orderBy(membroIdentidade.createdAt, membroIdentidade.id)
        .limit(1),
    );
    return vinculo === undefined ? null : vinculo;
  });

/** A sessão validada a partir do usuário, da sessão e do vínculo conferido. */
const montarSessaoValidada = (
  usuario: Pick<UsuarioDaSessao, "id" | "role" | "name" | "email">,
  sessao: Pick<SessaoBetterAuth["session"], "id" | "verComoAluno">,
  vinculo: VinculoSessao,
): Effect.Effect<SessaoValidada, ErroIdentidade> =>
  Effect.gen(function* () {
    const plataforma = usuario.role === "plataforma";
    const verComoAluno =
      sessao.verComoAluno && (plataforma || vinculo.papel === "admin");
    const contexto = yield* decodificar(contextoAutenticadoSchema, {
      usuarioId: usuario.id,
      empresaId: vinculo.empresaId,
      papeis: verComoAluno
        ? ["aluno"]
        : plataforma
          ? ["plataforma", vinculo.papel]
          : [vinculo.papel],
    });
    return {
      contexto,
      perfil: { nome: usuario.name, email: usuario.email },
      verComoAluno,
      podeVerComoAluno: plataforma || vinculo.papel === "admin",
      sessaoId: sessao.id,
    };
  });

const resolverSessao = (
  tx: TransacaoIdentidade,
  sessao: {
    readonly user: UsuarioDaSessao;
    readonly session: Pick<
      SessaoBetterAuth["session"],
      "id" | "activeOrganizationId" | "verComoAluno"
    >;
  },
): Effect.Effect<SessaoValidada | null, ErroIdentidade> =>
  lerVinculo(tx, sessao).pipe(
    Effect.flatMap((vinculo) =>
      vinculo === null
        ? Effect.succeed(null)
        : montarSessaoValidada(sessao.user, sessao.session, vinculo),
    ),
  );

/**
 * O que a sessão usa do cookie do cache do Better Auth. O vínculo entra no
 * cookie só depois de conferido no banco; sem ele (logo depois de entrar,
 * cookie de uma versão anterior ou vínculo inexistente), o cache não vale.
 */
const sessaoEmCacheSchema = Schema.Struct({
  session: Schema.Struct({
    id: Schema.String,
    token: Schema.String,
    verComoAluno: Schema.Boolean,
    vinculoEmpresaId: Schema.String,
    vinculoPapel: Schema.Literals(["aluno", "admin"]),
  }),
  user: Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    email: Schema.String,
    role: Schema.NullOr(Schema.String),
    banned: Schema.NullOr(Schema.Boolean),
  }),
});

/**
 * A sessão pelo cookie do cache, sem banco: o Better Auth confere a
 * assinatura e a validade do cookie (`getCookieCache`), e o token do cookie
 * da sessão precisa ser o mesmo do cache, como no `getSession` dele. Sem
 * cache válido e completo, `null`: a sessão é lida no banco.
 */
const sessaoEmCache = (
  headers: Headers,
  origem: string,
  segredo: string,
): Effect.Effect<SessaoValidada | null, ErroIdentidade> =>
  Effect.gen(function* () {
    const cookieSessao = getSessionCookie(headers);
    if (cookieSessao === null) return null;
    const cache = yield* naIdentidade(() =>
      getCookieCache(headers, {
        secret: segredo,
        strategy: "compact",
        isSecure: origem.startsWith("https://"),
      }),
    );
    const lida = Schema.decodeUnknownOption(sessaoEmCacheSchema)(cache);
    if (Option.isNone(lida)) return null;
    const { session, user } = lida.value;
    const fimDoToken = cookieSessao.lastIndexOf(".");
    if (fimDoToken < 0 || cookieSessao.slice(0, fimDoToken) !== session.token)
      return null;
    if (user.banned === true) return null;
    return yield* montarSessaoValidada(user, session, {
      empresaId: session.vinculoEmpresaId,
      papel: session.vinculoPapel,
    });
  });

type ChavePersistida = {
  readonly id: string;
  readonly name: string | null;
  readonly start: string | null;
  readonly createdAt: Date;
  readonly lastRequest: Date | null;
  readonly permissions: Record<string, string[]> | null;
};

/** Metadados públicos da chave: nunca o segredo nem o hash. */
const projetarChave = (
  chave: ChavePersistida,
): Effect.Effect<ChaveApi, ChaveApiPersistidaIncompleta | ErroIdentidade> => {
  if (chave.name === null) {
    return Effect.fail(
      new ChaveApiPersistidaIncompleta({ chaveApiId: chave.id, campo: "nome" }),
    );
  }
  if (chave.start === null) {
    return Effect.fail(
      new ChaveApiPersistidaIncompleta({
        chaveApiId: chave.id,
        campo: "prefixo",
      }),
    );
  }
  const { name: nome, start: prefixo } = chave;
  return decodificar(chaveApiSchema, {
    id: chave.id,
    nome,
    escopos: chave.permissions?.["mind"],
    prefixo,
    criadaEm: chave.createdAt.toISOString(),
    ultimoUsoEm:
      chave.lastRequest === null ? null : chave.lastRequest.toISOString(),
  });
};

export const criarRedefinicaoSenha = (
  url: string,
  origem: string,
  segredo: string,
  hashSenha: OperacoesHashSenha,
  headers: Headers,
  configuracao: ConfiguracaoEntregaRedefinicao,
) => ({
  pedirRedefinicaoSenha: (email: string) =>
    Effect.gen(function* () {
      if (configuracao.situacao === "indisponivel") {
        return yield* Effect.fail(new EntregaRedefinicaoIndisponivel());
      }
      return yield* configuracao.registro.registrar(email);
    }),
  processarPedidoRedefinicaoSenha: (
    email: string,
    entrega: EntregaRedefinicaoSenha,
  ) =>
    transacaoIdentidade(url, { tipo: "credenciais" }, (tx) =>
      Effect.gen(function* () {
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
        yield* naIdentidade(() =>
          auth.api.requestPasswordReset({ headers, body: { email } }),
        );
        return entregas;
      }),
    ).pipe(
      Effect.flatMap((entregas) =>
        Effect.forEach(
          entregas,
          (pendente) => {
            const link = new URL("/entrar", origem);
            link.searchParams.set("redefinir", "sim");
            link.hash = new URLSearchParams({
              token: pendente.token,
            }).toString();
            return entrega.enviar({
              email: pendente.email,
              link: link.toString(),
            });
          },
          { discard: true },
        ),
      ),
    ),
  redefinirSenha: (entrada: {
    readonly token: string;
    readonly novaSenha: string;
  }) =>
    transacaoIdentidade(url, { tipo: "credenciais" }, (tx) => {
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
      return naIdentidade(() =>
        auth.api.resetPassword({
          headers,
          body: { token: entrada.token, newPassword: entrada.novaSenha },
        }),
      ).pipe(Effect.as(null));
    }),
});

export const criarOperacoesIdentidade = (
  url: string,
  origem: string,
  segredo: string,
  hashSenha: OperacoesHashSenha,
  headers: Headers,
  armar: Despertador,
  /** Cookies que a resposta da requisição deve levar (cache da sessão). */
  cookiesResposta: string[],
) => {
  const coordenar = (
    tx: TransacaoIdentidade,
    fatos: readonly FatoParaPublicacao[],
  ) =>
    Effect.gen(function* () {
      const { registros, alarme } = coordenarPublicacao(fatos);
      for (const registro of registros) {
        if (registro.empresaId === null)
          return yield* new ErroIdentidade({
            causa: new Error("Identidade exige empresa"),
          });
        yield* aplicarEmpresaEvento(tx, registro.empresaId);
        yield* naIdentidade(() => tx.insert(coordenacoes).values(registro));
      }
      if (registros.length > 0)
        yield* armar(alarme).pipe(
          Effect.mapError((causa) => new ErroIdentidade({ causa })),
        );
      return { fatos, despertarEm: Date.parse(alarme.executarEm) };
    });
  const executar = <A, E>(
    contexto: ContextoTransacaoIdentidade,
    operacao: (
      tx: TransacaoIdentidade,
      auth: ReturnType<typeof criarBetterAuth>,
    ) => Effect.Effect<A, E>,
  ) =>
    transacaoIdentidade(url, contexto, (tx) =>
      operacao(
        tx,
        criarBetterAuth(tx, origem, segredo, hashSenha, contexto, {
          tipo: "nao_solicitada",
        }),
      ),
    );
  // A leitura no banco renova o cookie do cache da sessão: sem levá-lo na
  // resposta, o cache valeria só até 5 min depois do login.
  const lerSessao = (
    auth: ReturnType<typeof criarBetterAuth>,
    cache: "usar" | "ignorar",
  ) =>
    naIdentidade(() =>
      auth.api.getSession({
        headers,
        query: { disableCookieCache: cache === "ignorar" },
        returnHeaders: true,
      }),
    ).pipe(
      Effect.tap(({ headers: resposta }) =>
        Effect.sync(() => {
          cookiesResposta.push(...resposta.getSetCookie());
        }),
      ),
      Effect.map(({ response }) => response),
    );
  // Sem cache válido, a sessão e o vínculo são lidos no banco, e o vínculo
  // conferido é gravado na sessão quando mudou: o cookie refeito em seguida
  // o leva, e as próximas requisições em até 5 min não vão ao banco.
  const sessaoNoBanco = () =>
    executar({ tipo: "credenciais" }, (tx, auth) =>
      Effect.gen(function* () {
        const sessao = yield* lerSessao(auth, "ignorar");
        if (sessao === null) return null;
        const vinculo = yield* lerVinculo(tx, sessao);
        const empresaGravada = vinculo === null ? null : vinculo.empresaId;
        const papelGravado = vinculo === null ? null : vinculo.papel;
        if (
          sessao.session.vinculoEmpresaId !== empresaGravada ||
          sessao.session.vinculoPapel !== papelGravado
        ) {
          yield* naIdentidade(() =>
            tx
              .update(sessaoIdentidade)
              .set({
                vinculoEmpresaId: empresaGravada,
                vinculoPapel: papelGravado,
              })
              .where(eq(sessaoIdentidade.id, sessao.session.id)),
          );
          yield* lerSessao(auth, "ignorar");
        }
        return vinculo === null
          ? null
          : yield* montarSessaoValidada(sessao.user, sessao.session, vinculo);
      }),
    );
  // Sem o cookie da sessão, o Better Auth responde sem sessão sem ir ao
  // banco; aqui também não se abre transação para isso.
  const sessaoAtual = () =>
    getSessionCookie(headers) === null
      ? Effect.succeed(null)
      : sessaoEmCache(headers, origem, segredo).pipe(
          Effect.flatMap((emCache) =>
            emCache === null ? sessaoNoBanco() : Effect.succeed(emCache),
          ),
        );
  return {
    sessaoAtual,
    nomeParaCertificado: criarLeituraNomeCertificado(url),
    alunoPertenceAMinhaEmpresa: (
      contexto: ContextoAutenticado,
      usuarioId: UsuarioId,
    ) =>
      executar({ tipo: "empresa", contexto }, (tx) =>
        naIdentidade(() =>
          tx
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
            ),
        ).pipe(
          Effect.map(([aluno]) => aluno !== undefined && aluno.banido !== true),
        ),
      ),
    cadastrarAluno: (contexto: ContextoAutenticado, entrada: CadastroAluno) => {
      const usuarioId = usuarioIdSchema.parse(crypto.randomUUID());
      return executar(
        { tipo: "cadastro-aluno", contexto, usuarioId },
        (tx, auth) =>
          Effect.gen(function* () {
            // A rota já autorizou o admin. A API interna não aceita cabeçalhos
            // de usuário nem campos de cargo fornecidos pelo chamador.
            yield* naIdentidade(() =>
              auth.api.createUser({
                body: {
                  email: entrada.email,
                  name: entrada.nome,
                  password: entrada.senha,
                },
              }),
            );
            const agora = new Date();
            yield* naIdentidade(() =>
              tx.insert(membroIdentidade).values({
                id: crypto.randomUUID(),
                organizationId: contexto.empresaId,
                userId: usuarioId,
                role: "aluno",
                nomeCertificado: entrada.nome,
                createdAt: agora,
              }),
            );
            const evento = {
              id: eventoDominioIdSchema.parse(crypto.randomUUID()),
              tipo: "usuario.criado",
              versao: 1,
              empresa: contexto.empresaId,
              ocorridoEm: agora.toISOString(),
              payload: { usuarioId },
            } satisfies EventoDominio;
            const fato = yield* inserirFatoIdentidade(tx, url, evento);
            return { usuarioId, publicacao: yield* coordenar(tx, [fato]) };
          }),
      );
    },
    removerTitular: (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
      transacaoIdentidade(
        url,
        { tipo: "exclusao-titular", contexto, usuarioId },
        (tx) =>
          Effect.gen(function* () {
            const vinculos = yield* naIdentidade(() =>
              tx
                .select({ empresaId: membroIdentidade.organizationId })
                .from(membroIdentidade)
                .where(eq(membroIdentidade.userId, usuarioId)),
            );
            // FKs apagam todas as sessões, credenciais, convites do titular e vínculos.
            const [removido] = yield* naIdentidade(() =>
              tx
                .delete(usuarioIdentidade)
                .where(eq(usuarioIdentidade.id, usuarioId))
                .returning({ id: usuarioIdentidade.id }),
            );
            if (removido === undefined) return yield* coordenar(tx, []);
            yield* naIdentidade(() =>
              tx.execute(sql`select set_config('app.escopo', '', true)`),
            );
            const ocorridoEm = new Date().toISOString();
            const fatos = yield* Effect.forEach(vinculos, (vinculo) =>
              Effect.gen(function* () {
                const evento = {
                  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
                  tipo: "usuario.removido",
                  versao: 1,
                  empresa: yield* decodificar(
                    empresaIdSchema,
                    vinculo.empresaId,
                  ),
                  ocorridoEm,
                  payload: { usuarioId },
                } satisfies EventoDominio;
                yield* aplicarEmpresaEvento(tx, evento.empresa);
                return yield* inserirFatoIdentidade(tx, url, evento);
              }),
            );
            return yield* coordenar(tx, fatos);
          }),
      ),
    verificarChave: (chave: string) =>
      naIdentidade(() => defaultKeyHasher(chave)).pipe(
        Effect.flatMap((hash) =>
          executar(
            { tipo: "chave-api", hash },
            (
              tx,
              auth,
            ): Effect.Effect<ContextoChaveApi | null, ErroIdentidade> =>
              Effect.gen(function* () {
                // Fixa a linha até o commit: uma revogação concorrente não pode
                // transformar chave ausente em erro interno genérico do plugin.
                const [existente] = yield* naIdentidade(() =>
                  tx
                    .select({ id: chaveIdentidade.id })
                    .from(chaveIdentidade)
                    .where(eq(chaveIdentidade.key, hash))
                    .for("update"),
                );
                if (existente === undefined) {
                  return null;
                }
                const resposta = yield* naIdentidade(() =>
                  auth.api.verifyApiKey({
                    body: { key: chave },
                  }),
                );
                if (!resposta.valid || resposta.key === null) {
                  if (resposta.error?.code === "INVALID_API_KEY") {
                    return yield* new ErroIdentidade({
                      causa: resposta.error,
                    });
                  }
                  return null;
                }
                return yield* decodificar(contextoChaveApiSchema, {
                  empresaId: resposta.key.referenceId,
                  chaveApiId: resposta.key.id,
                  escopos: resposta.key.permissions?.["mind"],
                });
              }),
          ),
        ),
      ),
    criarChave: (contexto: ContextoAutenticado, entrada: EntradaChaveApi) =>
      executar({ tipo: "empresa", contexto }, (_tx, auth) =>
        Effect.gen(function* () {
          const criada = yield* naIdentidade(() =>
            auth.api.createApiKey({
              body: {
                organizationId: contexto.empresaId,
                userId: contexto.usuarioId,
                name: entrada.nome,
                permissions: { mind: [...entrada.escopos] },
              },
            }),
          );
          // O segredo sai só aqui, na emissão; a listagem projeta metadados.
          const projetada = yield* projetarChave(criada);
          return yield* decodificar(chaveApiCriadaSchema, {
            ...projetada,
            chave: criada.key,
          });
        }),
      ),
    listarChaves: (contexto: ContextoAutenticado) =>
      executar({ tipo: "empresa", contexto }, (_tx, auth) =>
        naIdentidade(() =>
          auth.api.listApiKeys({
            headers,
            query: { organizationId: contexto.empresaId },
          }),
        ).pipe(
          Effect.flatMap((listagem) =>
            Effect.forEach(listagem.apiKeys, projetarChave),
          ),
          Effect.map((chaves) =>
            [...chaves].sort(
              (a, b) =>
                a.criadaEm.localeCompare(b.criadaEm) ||
                a.id.localeCompare(b.id),
            ),
          ),
        ),
      ),
    revogarChave: (contexto: ContextoAutenticado, id: ChaveApiId) =>
      executar({ tipo: "empresa", contexto }, (_tx, auth) =>
        naIdentidade(() =>
          auth.api.deleteApiKey({ headers, body: { keyId: id } }),
        ).pipe(Effect.asVoid),
      ),
    listarMembros: (contexto: ContextoAutenticado) =>
      executar({ tipo: "empresa", contexto }, (tx) =>
        Effect.gen(function* () {
          const linhas = yield* naIdentidade(() =>
            tx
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
              .orderBy(membroIdentidade.createdAt, membroIdentidade.id),
          );
          const membros: readonly MembroDaEmpresa[] = yield* Effect.forEach(
            linhas,
            (linha) =>
              decodificar(membroDaEmpresaSchema, {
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
          const fato = yield* inserirFatoIdentidade(tx, url, evento);
          return { membros, publicacao: yield* coordenar(tx, [fato]) };
        }),
      ),
    entrar: (body: { readonly email: string; readonly password: string }) =>
      executar({ tipo: "credenciais" }, (tx, auth) =>
        Effect.gen(function* () {
          const resposta = yield* naIdentidade(() =>
            auth.api.signInEmail({
              headers,
              body,
              returnHeaders: true,
            }),
          );
          const [sessao] = yield* naIdentidade(() =>
            tx
              .select({
                id: sessaoIdentidade.id,
                activeOrganizationId: sessaoIdentidade.activeOrganizationId,
                verComoAluno: sessaoIdentidade.verComoAluno,
              })
              .from(sessaoIdentidade)
              .where(eq(sessaoIdentidade.token, resposta.response.token))
              .limit(1),
          );
          if (sessao === undefined) {
            return yield* new SessaoCriadaAusente();
          }
          const resolvida = yield* resolverSessao(tx, {
            user: resposta.response.user,
            session: sessao,
          });
          if (resolvida === null) {
            return yield* new UsuarioSemEmpresa({
              usuarioId: resposta.response.user.id,
            });
          }
          return {
            cookies: resposta.headers.getSetCookie(),
            sessao: resolvida.contexto,
          };
        }),
      ),
    sair: () =>
      executar({ tipo: "credenciais" }, (_tx, auth) =>
        naIdentidade(() =>
          auth.api.signOut({
            headers,
            returnHeaders: true,
          }),
        ).pipe(Effect.map((resposta) => resposta.headers.getSetCookie())),
      ),
    trocarSenha: (body: {
      readonly currentPassword: string;
      readonly newPassword: string;
    }) =>
      executar({ tipo: "credenciais" }, (_tx, auth) =>
        naIdentidade(() =>
          auth.api.changePassword({
            headers,
            body: { ...body, revokeOtherSessions: true },
            returnHeaders: true,
          }),
        ).pipe(Effect.map((resposta) => resposta.headers.getSetCookie())),
      ),
    marcarModoAluno: (sessaoId: string, ativo: boolean) =>
      executar({ tipo: "credenciais" }, (tx) =>
        naIdentidade(() =>
          tx
            .update(sessaoIdentidade)
            .set({ verComoAluno: ativo })
            .where(eq(sessaoIdentidade.id, sessaoId)),
        ).pipe(Effect.asVoid),
      ).pipe(
        // Depois do commit, o cache da sessão é refeito do banco: sem isso,
        // o modo aluno só mudaria quando o cookie vencesse.
        Effect.andThen(
          executar({ tipo: "credenciais" }, (_tx, auth) =>
            lerSessao(auth, "ignorar"),
          ),
        ),
        Effect.asVoid,
      ),
  };
};
