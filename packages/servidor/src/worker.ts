import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
  type SeloPublico,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { criarOperacoesIdentidade } from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import {
  criarConsumidorFilaCompartilhada,
  type CorpoFilaCompartilhada,
} from "./eventos/fila-compartilhada";
import { criarProtecaoWebhook } from "../modulos/integracoes/segredo";
import { criarEnvioWebhook } from "../modulos/integracoes/transporte";
import { criarPublicadorFila } from "./eventos/fila";
import { criarRouter } from "./rotas";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import type { AutorizarCatalogo } from "../modulos/midia/servico";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";
import { pngDoSelo } from "../modulos/progresso/imagem-selo";
import { FalhaProgresso } from "../modulos/progresso/portas";
import { comPreviaDoSelo } from "../modulos/progresso/previa-selo";
import { criarLerSelo } from "../modulos/progresso/selo";

export { HashSenha } from "./hash-senha";
export { AgendaMind } from "./agendamentos/composicao";

export { QrSessao } from "../modulos/eventos-ao-vivo/qr-sala";

const agendarExpurgoPrivacidade = (
  env: WorkerEnv,
  evento: Extract<
    EventoDominio,
    { tipo: "privacidade.marcador_expurgo_agendado" }
  >,
) =>
  Effect.tryPromise({
    try: () => {
      const { usuarioId, removidoEm, expurgarEm } = evento.payload;
      const tarefa = env.AGENDA.getByName(evento.id);
      return tarefa.agendar({
        executarEm: expurgarEm,
        acao: {
          tipo: "privacidade.expurgar_marcador",
          empresaId: evento.empresa,
          usuarioId,
          removidoEm,
        },
      });
    },
    catch: (cause) =>
      new Error("Falha ao agendar expurgo do marcador", { cause }),
  }).pipe(Effect.timeout("30 seconds"));

const criarBancoWorker = (env: WorkerEnv) =>
  criarServicoBanco(
    env.CONEXAO_BANCO.connectionString,
    criarPublicadorFila(env.FILA_EVENTOS),
  );

const protecaoWebhookWorker = (env: WorkerEnv) =>
  criarProtecaoWebhook(Redacted.make(env.INTEGRACOES_CHAVE_PROTECAO));

const consumirMensagem = (
  mensagem: Message<CorpoFilaCompartilhada>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const banco = yield* criarBancoWorker(env);
    const protecao = protecaoWebhookWorker(env);
    const consumir = criarConsumidorFilaCompartilhada({
      banco,
      fila: env.FILA_EVENTOS,
      processarEvento: (transacao, evento) =>
        Effect.gen(function* () {
          yield* consumirEventoPrivacidade(transacao, evento);
          yield* projetarEvento(transacao.consultas, evento);
        }),
      aposCommit: (evento) =>
        evento.tipo === "privacidade.marcador_expurgo_agendado"
          ? agendarExpurgoPrivacidade(env, evento)
          : Effect.void,
      enviarWebhook: criarEnvioWebhook(protecao.abrir, (pedido) =>
        fetch(pedido),
      ),
    });
    const resultado = yield* consumir(mensagem);
    if (resultado.estado === "nova_tentativa") {
      // O estado da tentativa e a DLQ são a fonte do diagnóstico. Não logue causa,
      // payload, headers nem dados do destino aqui: podem conter dados privados.
      console.warn("Nova tentativa de mensagem da fila", {
        id: mensagem.id,
        numero: mensagem.attempts,
      });
    }
  });

export const atenderWorker = async (
  request: Request,
  env: WorkerEnv,
  autorizarCatalogo: AutorizarCatalogo,
): Promise<Response> => {
  const url = new URL(request.url);
  const segredo = Redacted.make(env.MIDIA_CHAVE_LEITURA);
  if (url.pathname === caminhoLeituraMidia) {
    if (url.origin !== new URL(env.MIDIA_ORIGEM).origin) {
      return new Response(null, { status: 404 });
    }
    return Effect.runPromise(
      entregarMidia(request, url, env.MIDIA, env.MIDIA_IMAGENS, segredo),
    );
  }
  const { origin } = url;
  if (
    request.headers.has("origin") &&
    request.headers.get("origin") !== origin
  ) {
    return new Response(null, { status: 403 });
  }
  const cookies: string[] = [];
  const operacoes = criarOperacoesIdentidade(
    env.CONEXAO_BANCO.connectionString,
    origin,
    env.SEGREDO_IDENTIDADE,
    env.HASH_SENHA.getByName(crypto.randomUUID()),
    request.headers,
  );
  const borda = criarBordaIdentidade(operacoes, request.headers, cookies);
  const publicador = criarPublicadorFila(env.FILA_EVENTOS);
  const rpcHandler = new RPCHandler(
    criarRouter(
      borda,
      publicador,
      async (contexto, recurso, permitido) => {
        if (permitido) return;
        await Effect.runPromise(
          Effect.scoped(
            Effect.gen(function* () {
              const banco = yield* criarBancoWorker(env);
              yield* banco.executar(contexto, (tx) =>
                tx.registrarEvento({
                  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
                  tipo: "auditoria.registro_solicitado",
                  versao: 1,
                  empresa: contexto.empresaId,
                  ocorridoEm: new Date().toISOString(),
                  payload: {
                    usuarioId: contexto.usuarioId,
                    acao: "acesso_negado",
                    recurso,
                  },
                }),
              );
            }),
          ),
        );
        throw new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO);
      },
      (operacao) =>
        Effect.runPromise(
          Effect.scoped(
            Effect.flatMap(criarBancoWorker(env), (banco) =>
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
          ),
        ),
      env.PRAZOS_TITULAR,
      {
        abrirBanco: criarBancoWorker(env),
        autorizarCatalogo,
        armazenamento: criarArmazenamentoR2(
          env.MIDIA,
          env.MIDIA_UPLOAD,
          env.MIDIA_ORIGEM,
          segredo,
        ),
      },
      coordenadorQrDaSessao(env.QR_SESSAO),
      protecaoWebhookWorker(env),
    ),
  );
  const { matched, response } = await rpcHandler.handle(request, {
    prefix: "/rpc",
  });
  if (matched) {
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");
    for (const cookie of cookies) headers.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, headers });
  }
  return new Response("Not Found", { status: 404 });
};

/** A leitura pública do selo, pelo código, sem sessão. */
const lerSeloPublico = (env: WorkerEnv) =>
  criarLerSelo({
    executarPorCodigo: (_codigoSelo, ler) =>
      Effect.scoped(
        Effect.flatMap(criarBancoWorker(env), (banco) =>
          banco.executar({ escopo: "leitura-publica", usuarioId: null }, ler),
        ),
      ).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
  });

type LeituraSelo =
  | { readonly tipo: "encontrado"; readonly selo: SeloPublico }
  | { readonly tipo: "nao_encontrado" }
  | { readonly tipo: "falhou"; readonly causa: FalhaProgresso };

const buscarSelo = (env: WorkerEnv, codigoSelo: string) =>
  Effect.runPromise(
    lerSeloPublico(env)(codigoSelo).pipe(
      Effect.match({
        onSuccess: (selo): LeituraSelo => ({ tipo: "encontrado", selo }),
        onFailure: (causa): LeituraSelo =>
          causa.tipo === "nao_encontrado"
            ? { tipo: "nao_encontrado" }
            : { tipo: "falhou", causa },
      }),
    ),
  );

/**
 * A página pública do selo com a prévia para LinkedIn e afins: o documento
 * da interface ganha as tags com os dados do selo. Se a leitura falhar, o
 * documento segue sem elas e a própria página mostra o erro.
 */
export const atenderPreviaSelo = async (
  request: Request,
  env: WorkerEnv,
  codigoSelo: string,
  documento: Response,
): Promise<Response> => {
  const leitura = await buscarSelo(env, codigoSelo);
  if (leitura.tipo === "falhou") {
    console.error("Prévia do selo sem dados", leitura.causa);
    return documento;
  }
  return comPreviaDoSelo(
    documento,
    new URL(request.url),
    leitura.tipo === "encontrado" ? leitura.selo : null,
  );
};

/** A imagem da prévia do selo, guardada no cache da borda por um dia. */
export const atenderImagemSelo = async (
  request: Request,
  env: WorkerEnv,
  codigoSelo: string,
  aoTerminar: (tarefa: Promise<unknown>) => void,
): Promise<Response> => {
  const cache = await caches.open("selos");
  const guardada = await cache.match(request);
  if (guardada !== undefined) return guardada;
  const leitura = await buscarSelo(env, codigoSelo);
  if (leitura.tipo === "nao_encontrado") {
    return new Response(null, { status: 404 });
  }
  if (leitura.tipo === "falhou") {
    console.error("Imagem do selo sem dados", leitura.causa);
    return new Response(null, { status: 503 });
  }
  const png = await pngDoSelo(leitura.selo);
  // Cópia em ArrayBuffer próprio: o corpo da resposta não aceita a memória do WebAssembly.
  const resposta = new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=86400",
    },
  });
  aoTerminar(cache.put(request, resposta.clone()));
  return resposta;
};

// Conteúdo ainda não fornece a decisão da aula/pacote nesta composição.
const autorizarCatalogoSemConsumidor: AutorizarCatalogo = () =>
  Effect.succeed("indisponivel");

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return atenderWorker(request, env, autorizarCatalogoSemConsumidor);
  },

  async queue(
    batch: MessageBatch<CorpoFilaCompartilhada>,
    env: WorkerEnv,
  ): Promise<void> {
    const [mensagem] = batch.messages;
    if (mensagem === undefined) return;
    if (batch.messages.length !== 1) {
      throw new Error(
        "A fila compartilhada exige exatamente uma mensagem por lote",
      );
    }
    await Effect.runPromise(Effect.scoped(consumirMensagem(mensagem, env)));
  },
};
