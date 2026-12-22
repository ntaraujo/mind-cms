import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "./packages/servidor/src/banco/config-local";
import type { QrSessao } from "./packages/servidor/modulos/eventos-ao-vivo/qr-sala";
import { configurarPrazosTitular } from "./packages/servidor/modulos/privacidade/configuracao";
import type { AgendaMind } from "./packages/servidor/src/agendamentos/composicao";
import { maxRetriesFilaEventos } from "./packages/servidor/src/eventos/configuracao";
import type { HashSenha } from "./packages/servidor/src/hash-senha.ts";
import type { NotificacoesDaEmpresa } from "./packages/servidor/modulos/notificacoes/canal-tempo-real";

const origemPostgres = (url: string) => {
  const analisada = new URL(url);
  const porta = analisada.port === "" ? 5432 : Number(analisada.port);
  const senha = decodeURIComponent(analisada.password);
  if (senha === "") {
    throw new Error("URL do Postgres sem senha");
  }
  return {
    scheme: "postgres" as const,
    host: analisada.hostname,
    port: porta,
    database: analisada.pathname.replace(/^\//, ""),
    user: decodeURIComponent(analisada.username),
    password: Redacted.make(senha),
  };
};

const origemPostgresLocal = (database: string) => ({
  scheme: "postgres" as const,
  host: hostPostgresLocal,
  port: portaPostgresLocal,
  database,
  user: "mind_app",
  password: Redacted.make(""),
  sslmode: "disable" as const,
});

export const FilaEventos = Cloudflare.Queues.Queue("FilaEventos");
export const FilaEventosMorta = Cloudflare.Queues.Queue("FilaEventosMorta");
// O Alchemy só resolve Effect nas props inteiras do recurso, não num campo
// solto: com `cors` como Effect, o deploy real recebia o Effect em vez da lista.
export const Midia = Cloudflare.R2.Bucket(
  "Midia",
  Effect.orDie(
    Effect.gen(function* () {
      if (yield* Alchemy.ALCHEMY_DEV) {
        return {
          publicAccess: false,
          cors: [],
        } satisfies Cloudflare.R2.BucketProps;
      }
      return {
        publicAccess: false,
        cors: [
          {
            allowedMethods: ["PUT"],
            allowedOrigins: [yield* Config.String("MIND_APP_ORIGEM")],
            allowedHeaders: ["content-type", "if-none-match"],
          },
        ],
      } satisfies Cloudflare.R2.BucketProps;
    }),
  ),
);

// Sem domínio próprio: o app fica no endereço grátis do workers.dev,
// https://mind-cms.<subdomínio-da-conta>.workers.dev. O nome fixo deixa esse
// endereço previsível, e é ele que vai em MIND_APP_ORIGEM (CORS do R2).
export const Worker = Cloudflare.Website.Vite("Servidor", {
  name: "mind-cms",
  rootDir: "./packages/ui",
  main: "../../worker.ts",
  compatibility: {
    flags: ["nodejs_compat"],
    date: "2026-11-24",
  },
  env: {
    VITE_CONTRATO: "servidor",
    DATABASE_URL_DISPATCHER: Effect.gen(function* () {
      if (yield* Alchemy.ALCHEMY_DEV) {
        const issue = yield* Config.String("MIND_ISSUE");
        const banco = yield* nomeBancoDaIssue(issue);
        return Redacted.make(
          `postgres://mind_dispatcher_vinculo@${hostPostgresLocal}:${portaPostgresLocal}/${banco}`,
        );
      }
      return yield* Config.Redacted("DATABASE_URL_DISPATCHER");
    }),
    CONEXAO_BANCO: Effect.gen(function* () {
      if (yield* Alchemy.ALCHEMY_DEV) {
        const issue = yield* Config.String("MIND_ISSUE");
        const origem = origemPostgresLocal(yield* nomeBancoDaIssue(issue));
        return yield* Cloudflare.Hyperdrive.Connection("ConexaoBanco", {
          origin: origem,
          dev: origem,
        });
      }
      const urlBanco = yield* Config.Redacted("DATABASE_URL_APP");
      return yield* Cloudflare.Hyperdrive.Connection("ConexaoBanco", {
        origin: origemPostgres(Redacted.value(urlBanco)),
      });
    }),
    PRAZOS_TITULAR: configurarPrazosTitular,
    FILA_EVENTOS: FilaEventos,
    NOME_FILA_MORTA: Effect.map(FilaEventosMorta, (fila) => fila.queueName),
    INTEGRACOES_CHAVE_PROTECAO: Config.Redacted("INTEGRACOES_CHAVE_PROTECAO"),
    MIDIA: Midia,
    SEGREDO_IDENTIDADE: Config.Redacted("BETTER_AUTH_SECRET"),
    QR_SESSAO: Cloudflare.DurableObject<QrSessao>("QrSessao"),
    MIDIA_UPLOAD: Cloudflare.R2.S3Credentials(Midia, { access: "write" }),
    MIDIA_ORIGEM: Cloudflare.Worker.URL,
    MIDIA_CHAVE_LEITURA: Config.Redacted("MIDIA_CHAVE_LEITURA"),
    MIDIA_IMAGENS: Cloudflare.Images.Images("MIDIA_IMAGENS"),
    HASH_SENHA: Cloudflare.DurableObject<HashSenha>("HashSenha"),
    AGENDA: Cloudflare.DurableObject<AgendaMind>("AgendaMind"),
    NOTIFICACOES: Cloudflare.DurableObject<NotificacoesDaEmpresa>(
      "NotificacoesDaEmpresa",
    ),
    IA_TUTOR: Cloudflare.Workers.AI("IA_TUTOR"),
    LIMITE_TUTOR: Cloudflare.Workers.RateLimit("LIMITE_TUTOR", {
      namespaceId: 14,
      simple: { limit: 10, period: 60 },
    }),
  },
});

export type WorkerEnv = Cloudflare.InferEnv<typeof Worker>;

export default Alchemy.Stack(
  "mind-cms",
  {
    providers: Cloudflare.providers(),
    // O estado do deploy fica na própria conta Cloudflare (Worker do Alchemy),
    // para qualquer máquina implantar a mesma pilha; no modo local, em disco.
    state: Layer.unwrap(
      Effect.map(Effect.orDie(Alchemy.ALCHEMY_DEV), (dev) =>
        dev ? Alchemy.localState() : Cloudflare.state(),
      ),
    ),
  },
  Effect.gen(function* () {
    const fila = yield* FilaEventos;
    const filaMorta = yield* FilaEventosMorta;
    yield* Midia;
    const worker = yield* Worker;
    yield* Cloudflare.Queues.Consumer("ConsumidorEventos", {
      queueId: fila.queueId,
      scriptName: worker.workerName,
      deadLetterQueue: filaMorta.queueName,
      settings: { batchSize: 1, maxRetries: maxRetriesFilaEventos },
    });
    yield* Cloudflare.Queues.Consumer("ConsumidorEventosMortos", {
      queueId: filaMorta.queueId,
      scriptName: worker.workerName,
      settings: { batchSize: 1, maxRetries: maxRetriesFilaEventos },
    });
    return {
      url: worker.url,
    };
  }),
);
