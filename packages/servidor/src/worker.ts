import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
  type SeloPublico,
} from "@mind/contrato";
import { createRouterClient, ORPCError } from "@orpc/server";
import { criarRotasPublicacaoServico } from "../modulos/conteudo/publicacao-servico";
import { criarRotasMidiaTutorServico } from "../modulos/midia/tutor-servico";
import { criarDefinidores, criarNegacaoIndexacao } from "./rotas/contexto";
import { criarRotaAuditoriaServico } from "../modulos/privacidade/rotas";
import { criarConsumidorIndexacaoTutor } from "./eventos/tutor";
import { criarConsumidorNotificacoes } from "./eventos/notificacoes";
import { criarConsumidorProgresso } from "./eventos/progresso";
import { criarConsumidorRecomendacao } from "./eventos/recomendacao";
import {
  criarOperacoesIdentidade,
  criarRedefinicaoSenha,
} from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { Cause, Console, Data, Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import { gravarEntregasDoEvento } from "../modulos/integracoes/consumidor";
import {
  assinarTutor,
  assinarWorker,
  type ConsumidorEvento,
} from "./eventos/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import {
  criarConsumidorFilaCompartilhada,
  type CorpoFilaCompartilhada,
} from "./eventos/fila-compartilhada";
import { criarProtecaoWebhook } from "../modulos/integracoes/segredo";
import {
  criarEnvioWebhook,
  transmitirPorFetch,
} from "../modulos/integracoes/transporte";
import { criarPublicadorFila } from "./eventos/fila";
import {
  criarReceptorDesfechos,
  type ReceptorDesfecho,
} from "./eventos/publicador";
import { criarRouter } from "./rotas";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";
import { pngDoSelo } from "../modulos/progresso/imagem-selo";
import { FalhaProgresso } from "../modulos/progresso/portas";
import { comPreviaDoSelo } from "../modulos/progresso/previa-selo";
import { criarModelosWorkersAI } from "../modulos/tutor/modelos";
import { criarLimiteTutor } from "./rotas/tutor-limite";
import { criarArmazenamentoTutor } from "./rotas/tutor-armazenamento";
import { criarDependenciasNotificacoes } from "./notificacoes/composicao";
import { criarModeloRecomendacao } from "./rotas/recomendacao-modelo";
import { criarAgendaRetencaoTutor } from "./rotas/tutor-retencao";
import { operacoesHashSenhaRemotas } from "./hash-senha";

export { HashSenha } from "./hash-senha";
export { AgendaMind } from "./agendamentos/composicao";

export { QrSessao } from "../modulos/eventos-ao-vivo/qr-sala";
export { NotificacoesDaEmpresa } from "../modulos/notificacoes/canal-tempo-real";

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

const criarBancoWorker = (env: WorkerEnv, receber: ReceptorDesfecho) =>
  criarServicoBanco(
    env.CONEXAO_BANCO.connectionString,
    criarPublicadorFila(env.FILA_EVENTOS),
    receber,
  );

const protecaoWebhookWorker = (env: WorkerEnv) =>
  criarProtecaoWebhook(Redacted.make(env.INTEGRACOES_CHAVE_PROTECAO));

const consumirMensagem = (
  mensagem: Message<CorpoFilaCompartilhada>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const receptor = criarReceptorDesfechos();
    const abrirBanco = criarBancoWorker(env, receptor.receber);
    const banco = yield* abrirBanco;
    const { acordar, repositorio } = criarDependenciasNotificacoes(
      abrirBanco,
      env.NOTIFICACOES,
    );
    const protecao = protecaoWebhookWorker(env);
    const modelos = criarModelosWorkersAI(env.IA_TUTOR);
    const resolverServico = {
      autenticado: () => Effect.succeed(null),
      chaveApi: () => Effect.succeed(null),
      servico: () => null,
    };
    const auditar: Parameters<typeof criarConsumidorProgresso>[1] = (operacao) =>
      operacao.pipe(Effect.provideService(ServicoBanco, banco), Effect.scoped);
    const progresso = criarConsumidorProgresso(resolverServico, auditar);
    const recomendacao = criarConsumidorRecomendacao(resolverServico, auditar);
    const notificacoes = criarConsumidorNotificacoes(repositorio, resolverServico, auditar);
    const metricas: ConsumidorEvento<"metricas">["consumir"] = (tx, evento) =>
      projetarEvento(tx.consultas, evento);
    const consumirTutor: ConsumidorEvento<"tutor">["consumir"] = (transacao, evento, executarComoServico) =>
            Effect.gen(function* () {
                const indexar = criarConsumidorIndexacaoTutor(
                  modelos,
                  (tentativa) => {
                    const resolver = {
                      autenticado: () => Effect.succeed(null),
                      chaveApi: () => Effect.succeed(null),
                      servico: tentativa.autenticar,
                    };
                    const { comServico } = criarDefinidores(resolver);
                    const auditoria = criarRotaAuditoriaServico(
                      resolver,
                      (operacao) =>
                        operacao.pipe(Effect.provideService(ServicoBanco, banco)),
                    );
                    const negar = criarNegacaoIndexacao((context) =>
                      createRouterClient(auditoria, { context }),
                    );
                    const publicacao = createRouterClient(
                      criarRotasPublicacaoServico(comServico, transacao, negar),
                      {
                        context: tentativa.contexto,
                      },
                    );
                    const midia = createRouterClient(
                      criarRotasMidiaTutorServico(
                        comServico,
                        transacao,
                        Effect.tryPromise({
                          try: (signal) =>
                            publicacao.aulaAtual(undefined, { signal }),
                          catch: (causa) => causa,
                        }),
                        env.MIDIA,
                        negar,
                      ),
                      { context: tentativa.contexto },
                    );
                    return {
                      aulaAtual: publicacao.aulaAtual,
                      documentoAtual: publicacao.documentoAtual,
                      lerLegenda: midia.lerLegenda,
                    };
                  },
                );
                const indice = yield* executarComoServico(
                  "tutor",
                  (tentativa) => indexar(transacao, evento, tentativa),
                );
                if (indice.falhaTranscricao !== null) {
                  return {
                    tipo: "falha_transcricao_tutor" as const,
                    falha: Redacted.make(indice.falhaTranscricao),
                  };
                }
              return undefined;
            });
    const tutor = Object.freeze({ nome: "tutor" as const, consumir: consumirTutor });
    const consumir = criarConsumidorFilaCompartilhada({
      banco,
      falhasPublicacao: receptor.falhas,
      despertar: (evento) => acordar(evento.empresa, evento.payload.usuarioId),
      fila: env.FILA_EVENTOS,
      consumidores: Object.freeze({
        privacidade: assinarWorker("privacidade", {
          "usuario.removido": consumirEventoPrivacidade,
          "auditoria.registro_solicitado": consumirEventoPrivacidade,
        }),
        progresso: assinarWorker("progresso", { "presenca.registrada": progresso.consumir }),
        recomendacao: assinarWorker("recomendacao", {
          "matricula.criada": recomendacao.consumir,
          "aula.concluida": recomendacao.consumir,
          "curso.concluido": recomendacao.consumir,
          "trilha.concluida": recomendacao.consumir,
          "sinal.recebido": recomendacao.consumir,
        }),
        notificacoes: assinarWorker("notificacoes", {
          "prioridade.definida": notificacoes.consumir,
          "inscricao.confirmada": notificacoes.consumir,
          "aula.concluida": notificacoes.consumir,
        }),
        metricas: assinarWorker("metricas", {
          "matricula.criada": metricas,
          "aula.iniciada": metricas,
          "aula.concluida": metricas,
          "curso.concluido": metricas,
          "presenca.registrada": metricas,
          "inscricao.confirmada": metricas,
          "tutor.respondido": metricas,
        }),
        tutor: assinarTutor({
          "aula.publicada": tutor,
          "documento_apoio.publicado": tutor,
        }),
        integracoes: assinarWorker("integracoes", {
          "aula.publicada": gravarEntregasDoEvento,
          "matricula.criada": gravarEntregasDoEvento,
          "aula.iniciada": gravarEntregasDoEvento,
          "aula.concluida": gravarEntregasDoEvento,
          "trilha.concluida": gravarEntregasDoEvento,
          "reflexao.enviada": gravarEntregasDoEvento,
          "presenca.registrada": gravarEntregasDoEvento,
          "checkin.respondido": gravarEntregasDoEvento,
        }),
      }),
      aposCommit: (evento) => agendarExpurgoPrivacidade(env, evento),
      enviarWebhook: criarEnvioWebhook(protecao.abrir, transmitirPorFetch),
    });
    return yield* consumir(mensagem).pipe(
      Effect.ensuring(Effect.sync(receptor.decidir)),
    );
  });

export const atenderWorker = (request: Request, env: WorkerEnv) =>
  Effect.runPromise(atenderRequisicao(request, env));

const atenderRequisicao = (request: Request, env: WorkerEnv) => {
  const url = new URL(request.url);
  const segredo = Redacted.make(env.MIDIA_CHAVE_LEITURA);
  if (url.pathname === caminhoLeituraMidia) {
    if (url.origin !== new URL(env.MIDIA_ORIGEM).origin) {
      return Effect.succeed(new Response(null, { status: 404 }));
    }
    return entregarMidia(request, url, env.MIDIA, env.MIDIA_IMAGENS, segredo);
  }
  const { origin } = url;
  if (
    request.headers.has("origin") &&
    request.headers.get("origin") !== origin
  ) {
    return Effect.succeed(new Response(null, { status: 403 }));
  }
  const cookies: string[] = [];
  const hashSenha = operacoesHashSenhaRemotas(
    env.HASH_SENHA.getByName(crypto.randomUUID()),
  );
  const operacoes = criarOperacoesIdentidade(
    env.CONEXAO_BANCO.connectionString,
    origin,
    env.SEGREDO_IDENTIDADE,
    hashSenha,
    request.headers,
  );
  const borda = criarBordaIdentidade(operacoes, request.headers, cookies);
  const redefinicaoSenha = criarRedefinicaoSenha(
    env.CONEXAO_BANCO.connectionString,
    origin,
    env.SEGREDO_IDENTIDADE,
    hashSenha,
    request.headers,
    { situacao: "indisponivel" },
  );
  const publicador = criarPublicadorFila(env.FILA_EVENTOS);
  const receptor = criarReceptorDesfechos();
  const abrirBanco = criarBancoWorker(env, receptor.receber);
  const progresso = {
    abrirBanco,
    abrirBancoSerializable: abrirBanco,
    selo: {
      lerSeloPublico: (codigoSelo) =>
        lerSeloNoBanco(abrirBanco, codigoSelo),
    },
  } satisfies Parameters<typeof criarRouter>[10]["progresso"];
  const recomendacao = {
    abrirBanco,
    modelo: criarModeloRecomendacao(env.IA_TUTOR),
  };
  const { repositorio, acompanhar } = criarDependenciasNotificacoes(
    abrirBanco,
    env.NOTIFICACOES,
  );
  const notificacoes = {
    repositorio,
    acompanhar,
  } satisfies Parameters<typeof criarRouter>[10]["notificacoes"];
  const agendaTutor = criarAgendaRetencaoTutor(env.AGENDA);
  const tutor = {
    armazenamento: criarArmazenamentoTutor(abrirBanco),
    modelos: criarModelosWorkersAI(env.IA_TUTOR),
    aplicarLimite: criarLimiteTutor(env.LIMITE_TUTOR),
    relatarFalhaPergunta: (fase) =>
      Effect.sync(() => console.error("Falha na pergunta do Tutor", { fase })),
    relatarFalhaCancelamento: (falha) =>
      Effect.sync(() =>
        console.error("Falha no cancelamento da retenção do Tutor", {
          fronteira: falha.fronteira,
        }),
      ),
    relatarFalhaAgendamento: (eventoId, falha) =>
      console.error(
        Cause.isTimeoutError(falha.causa)
          ? "PrazoAgendamentoRetencaoTutor"
          : "FalhaAgendamentoRetencaoTutor",
        { eventoId },
      ),
    agendarRetencao: agendaTutor.agendarAposConfirmacao,
    cancelarRetencao: agendaTutor.cancelarRetencao,
  } satisfies Parameters<typeof criarRouter>[10]["tutor"];
  const rpcHandler = new RPCHandler(
    criarRouter(
      borda,
      redefinicaoSenha,
      publicador,
      receptor.receber,
      (contexto, recurso, permitido) =>
        permitido
          ? Effect.void
          : Effect.scoped(
              Effect.gen(function* () {
                const banco = yield* abrirBanco;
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
            ).pipe(
              // A falha do registro sobe com a causa original.
              Effect.mapError(
                (cause) => new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
              ),
              Effect.andThen(
                Effect.fail(
                  new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO),
                ),
              ),
            ),
      (operacao) =>
        Effect.scoped(
          Effect.flatMap(abrirBanco, (banco) =>
            operacao.pipe(Effect.provideService(ServicoBanco, banco)),
          ),
        ),
      env.PRAZOS_TITULAR,
      {
        abrirBanco,
        bucket: env.MIDIA,
        armazenamento: criarArmazenamentoR2(
          env.MIDIA,
          env.MIDIA_UPLOAD,
          env.MIDIA_ORIGEM,
          segredo,
        ),
      },
      coordenadorQrDaSessao(env.QR_SESSAO),
      protecaoWebhookWorker(env),
      {
        progresso,
        recomendacao: (
          _configuracao,
          _progresso,
          lerLembreteTitular,
          leituras,
        ) => ({
          ...recomendacao,
          executarPerfil: (contexto, operacao) =>
            Effect.scoped(
              abrirBanco.pipe(
                Effect.flatMap((banco) => banco.executar(contexto, operacao)),
                Effect.map(({ resultado }) => resultado),
              ),
            ),
          fontes: {
            ler: leituras.ler,
            alunoAtivo: (_ator, usuarioId) => leituras.alunoAtivo(usuarioId),
            lerLembreteTitular,
          },
        }),
        notificacoes,
        tutor,
      },
    ),
  );
  // Fronteira com o oRPC: a falha do handler sobe com a causa original.
  return Effect.tryPromise({
    try: () =>
      rpcHandler.handle(request, {
        prefix: "/rpc",
        context: { capacidadeServico: null, capacidadeTransacao: null },
      }),
    catch: (causa) => causa,
  }).pipe(
    Effect.ensuring(Effect.sync(receptor.decidir)),
    Effect.map(({ matched, response }) => {
      if (matched) {
        const headers = new Headers(response.headers);
        headers.set("cache-control", "no-store");
        for (const cookie of cookies) headers.append("set-cookie", cookie);
        return new Response(response.body, {
          status: response.status,
          headers,
        });
      }
      return new Response("Not Found", { status: 404 });
    }),
  );
};

const lerSeloNoBanco = (
  abrirBanco: ReturnType<typeof criarBancoWorker>,
  codigoSelo: string,
) =>
  Effect.scoped(
    abrirBanco.pipe(
      Effect.timeout("5 seconds"),
      Effect.mapError((causa) => new FalhaProgresso({ tipo: "interno", causa })),
      Effect.flatMap((banco) => banco.lerSeloPublico(codigoSelo)),
    ),
  );

type LeituraSelo =
  | { readonly tipo: "encontrado"; readonly selo: SeloPublico }
  | { readonly tipo: "nao_encontrado" }
  | { readonly tipo: "falhou"; readonly causa: FalhaProgresso };

const buscarSelo = (env: WorkerEnv, codigoSelo: string) =>
  lerSeloNoBanco(
    criarBancoWorker(env, criarReceptorDesfechos().receber),
    codigoSelo,
  ).pipe(
    Effect.match({
      onSuccess: (selo): LeituraSelo => ({ tipo: "encontrado", selo }),
      onFailure: (causa): LeituraSelo =>
        causa.tipo === "nao_encontrado"
          ? { tipo: "nao_encontrado" }
          : { tipo: "falhou", causa },
    }),
  );

/** O documento da interface, gerado pelo SSR (fronteira em Promise). */
class FalhaDocumentoSelo extends Data.TaggedError("FalhaDocumentoSelo")<{
  readonly causa: unknown;
}> {}

const responderFalhaSelo = (
  etapa: "documento" | "imagem" | "leitura",
  prazo: boolean,
) =>
  Console.error("Falha ao servir selo", { etapa, prazo }).pipe(
    Effect.as(new Response(null, { status: prazo ? 504 : 503 })),
  );

/**
 * A página pública do selo com a prévia para LinkedIn e afins: o documento
 * da interface ganha as tags com os dados do selo. Se a leitura falhar, o
 * documento segue sem elas e a própria página mostra o erro: a falha é da
 * prévia, não da página (§2.4).
 */
export const atenderPreviaSelo = (
  request: Request,
  env: WorkerEnv,
  codigoSelo: string,
  documento: (pedido: Request) => Response | Promise<Response>,
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const [leitura, pagina] = yield* Effect.all(
        [
          buscarSelo(env, codigoSelo),
          Effect.tryPromise((signal) =>
            Promise.resolve(documento(new Request(request, { signal }))),
          ).pipe(
            Effect.timeout("30 seconds"),
            Effect.mapError((causa) => new FalhaDocumentoSelo({ causa })),
          ),
        ],
        { concurrency: 2 },
      );
      if (leitura.tipo === "falhou") {
        yield* Console.error("Prévia do selo sem dados", {
          tipo: leitura.causa.tipo,
          prazo: Cause.isTimeoutError(leitura.causa.causa),
        });
        return pagina;
      }
      if (pagina.status !== 200) return pagina;
      return yield* Effect.try({
        try: () =>
          comPreviaDoSelo(
            pagina,
            new URL(request.url),
            leitura.tipo === "encontrado" ? leitura.selo : null,
          ),
        catch: (causa) => new FalhaDocumentoSelo({ causa }),
      }).pipe(
        Effect.catchIf(
          () => !pagina.bodyUsed && pagina.body?.locked !== true,
          ({ causa }) =>
            Console.error("Falha ao inserir a prévia do selo", {
              erroDeTipo: causa instanceof TypeError,
            }).pipe(Effect.as(pagina)),
        ),
      );
    }).pipe(
      Effect.catch(({ causa }) =>
        responderFalhaSelo("documento", Cause.isTimeoutError(causa)),
      ),
    ),
    { signal: request.signal },
  );

/** O cache da borda (fronteira em Promise) falhou. */
class FalhaCacheSelo extends Data.TaggedError("FalhaCacheSelo")<{
  readonly etapa: "abrir" | "consultar" | "gravar";
  readonly causa: unknown;
}> {}

const registrarFalhaCache = ({ etapa, causa }: FalhaCacheSelo) =>
  Console.error("Falha no cache do selo", {
    etapa,
    prazo: Cause.isTimeoutError(causa),
  });

const consultarCacheSelo = (request: Request) =>
  Effect.gen(function* () {
    const cache = yield* Effect.tryPromise(() => caches.open("selos")).pipe(
      Effect.timeout("5 seconds"),
      Effect.mapError((causa) => new FalhaCacheSelo({ etapa: "abrir", causa })),
    );
    const guardada = yield* Effect.tryPromise(() => cache.match(request)).pipe(
      Effect.timeout("5 seconds"),
      Effect.mapError(
        (causa) => new FalhaCacheSelo({ etapa: "consultar", causa }),
      ),
    );
    return { cache, guardada };
  }).pipe(
    Effect.tapError(registrarFalhaCache),
    Effect.result,
  );

/** A imagem da prévia do selo, guardada no cache da borda por um dia. */
export const atenderImagemSelo = (
  request: Request,
  env: WorkerEnv,
  codigoSelo: string,
  aoTerminar: (tarefa: Effect.Effect<void>) => void,
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const consulta = yield* consultarCacheSelo(request);
      if (consulta._tag === "Success" && consulta.success.guardada !== undefined)
        return consulta.success.guardada;
      const leitura = yield* buscarSelo(env, codigoSelo);
      if (leitura.tipo === "nao_encontrado") {
        return new Response(null, { status: 404 });
      }
      if (leitura.tipo === "falhou") {
        return yield* responderFalhaSelo(
          "leitura",
          Cause.isTimeoutError(leitura.causa.causa),
        );
      }
      const png = yield* pngDoSelo(leitura.selo).pipe(
        Effect.timeout("10 seconds"),
      );
      // Cópia em ArrayBuffer próprio: o corpo da resposta não aceita a memória do WebAssembly.
      const resposta = new Response(new Uint8Array(png), {
        headers: {
          "content-type": "image/png",
          "cache-control": "public, max-age=86400",
        },
      });
      // Guardar no cache é efeito secundário: segue depois da resposta.
      if (consulta._tag === "Success") {
        const copia = resposta.clone();
        aoTerminar(
          Effect.tryPromise(() =>
            consulta.success.cache.put(request, copia),
          ).pipe(
            Effect.timeout("5 seconds"),
            Effect.mapError(
              (causa) => new FalhaCacheSelo({ etapa: "gravar", causa }),
            ),
            Effect.catch(registrarFalhaCache),
          ),
        );
      }
      return resposta;
    }).pipe(
      Effect.catch((causa) =>
        responderFalhaSelo("imagem", Cause.isTimeoutError(causa)),
      ),
    ),
    { signal: request.signal },
  );

// Conteúdo ainda não fornece a decisão da aula/pacote nesta composição.
export default {
  fetch(request: Request, env: WorkerEnv) {
    return atenderWorker(request, env);
  },

  queue(batch: MessageBatch<CorpoFilaCompartilhada>, env: WorkerEnv) {
    return Effect.runPromise(consumirLote(batch, env));
  },
};

/** O lote da fila compartilhada veio com mais de uma mensagem. */
class LoteFilaInvalido extends Data.TaggedError("LoteFilaInvalido")<{
  readonly quantidade: number;
}> {}

const consumirLote = (
  batch: MessageBatch<CorpoFilaCompartilhada>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const [mensagem] = batch.messages;
    if (mensagem === undefined) return;
    if (batch.messages.length !== 1) {
      return yield* new LoteFilaInvalido({
        quantidade: batch.messages.length,
      });
    }
    const resultado = yield* Effect.scoped(consumirMensagem(mensagem, env));
    for (const secundario of resultado.secundarios) {
      switch (secundario.resultado.tipo) {
        case "falha_transcricao_tutor":
          console.error("Transcrição do Tutor indisponível", {
            eventoId: secundario.eventoId,
            consumidor: secundario.consumidor,
          });
          break;
      }
    }
    if (resultado.estado === "nova_tentativa") {
      console.warn("Nova tentativa de mensagem da fila", {
        id: mensagem.id,
        numero: mensagem.attempts,
      });
    }
  });
