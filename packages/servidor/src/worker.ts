import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { createRouterClient, ORPCError } from "@orpc/server";
import { criarRotasPublicacaoServico } from "../modulos/conteudo/publicacao-servico";
import { criarRotasMidiaTutorServico } from "../modulos/midia/tutor-servico";
import { criarDefinidores } from "./rotas/contexto";
import { criarConsumidorIndexacaoTutor } from "./eventos/tutor";
import { criarConsumidorProgresso } from "./eventos/progresso";
import {
  criarOperacoesIdentidade,
  criarRedefinicaoSenha,
} from "../modulos/identidade/auth";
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
import {
  criarReceptorDesfechos,
  type ReceptorDesfecho,
} from "./eventos/publicador";
import { criarRouter } from "./rotas";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";
import { criarModelosWorkersAI } from "../modulos/tutor/modelos";
import { criarLimiteTutor } from "./rotas/tutor-limite";
import { criarArmazenamentoTutor } from "./rotas/tutor-armazenamento";
import { criarDependenciasNotificacoes } from "./notificacoes/composicao";
import { criarModeloRecomendacao } from "./rotas/recomendacao-modelo";
import { criarAgendaRetencaoTutor } from "./rotas/tutor-retencao";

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
    const { acordar } = criarDependenciasNotificacoes(
      abrirBanco,
      env.NOTIFICACOES,
    );
    const protecao = protecaoWebhookWorker(env);
    const modelos = criarModelosWorkersAI(env.IA_TUTOR);
    const consumir = criarConsumidorFilaCompartilhada({
      banco,
      falhasPublicacao: receptor.falhas,
      despertar: (evento) => acordar(evento.empresa, evento.payload.usuarioId),
      fila: env.FILA_EVENTOS,
      consumidores: [
        { nome: "privacidade", consumir: consumirEventoPrivacidade },
        criarConsumidorProgresso(
          {
            autenticado: () => null,
            chaveApi: () => null,
            servico: () => null,
          },
          (operacao) =>
            Effect.runPromise(
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
        ),
        {
          nome: "metricas",
          consumir: (tx, evento) => projetarEvento(tx.consultas, evento),
        },
        {
          nome: "tutor",
          consumir: (transacao, evento, executarComoServico) =>
            Effect.gen(function* () {
              if (
                evento.tipo === "aula.publicada" ||
                evento.tipo === "documento_apoio.publicado"
              ) {
                const indexar = criarConsumidorIndexacaoTutor(
                  modelos,
                  (tentativa) => {
                    const { comServico } = criarDefinidores({
                      autenticado: () => null,
                      chaveApi: () => null,
                      servico: tentativa.autenticar,
                    });
                    const publicacao = createRouterClient(
                      criarRotasPublicacaoServico(comServico, transacao),
                      {
                        context: tentativa.contexto,
                      },
                    );
                    const midia = createRouterClient(
                      criarRotasMidiaTutorServico(
                        comServico,
                        transacao,
                        (signal) =>
                          publicacao.aulaAtual(
                            undefined,
                            signal === undefined ? {} : { signal },
                          ),
                        env.MIDIA,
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
              }
              return undefined;
            }),
        },
      ],
      aposCommit: (evento, concluidos) =>
        Effect.gen(function* () {
          if (
            concluidos.includes("privacidade") &&
            evento.tipo === "privacidade.marcador_expurgo_agendado"
          )
            yield* agendarExpurgoPrivacidade(env, evento);
        }),
      enviarWebhook: criarEnvioWebhook(protecao.abrir, (pedido) =>
        fetch(pedido),
      ),
    });
    return yield* consumir(mensagem).pipe(
      Effect.ensuring(Effect.sync(receptor.decidir)),
    );
  });

export const atenderWorker = async (
  request: Request,
  env: WorkerEnv,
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
  const hashSenha = env.HASH_SENHA.getByName(crypto.randomUUID());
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
        Effect.scoped(
          abrirBanco.pipe(
            Effect.flatMap((banco) => banco.lerSeloPublico(codigoSelo)),
          ),
        ),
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
    relatarFalhaAgendamento: (_registro, falha) =>
      Effect.sync(() =>
        console.error("Falha no agendamento da retenção do Tutor", {
          fronteira: falha.fronteira,
        }),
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
      async (contexto, recurso, permitido) => {
        if (permitido) return;
        await Effect.runPromise(
          Effect.scoped(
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
          ),
        );
        throw new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO);
      },
      (operacao) =>
        Effect.runPromise(
          Effect.scoped(
            Effect.flatMap(abrirBanco, (banco) =>
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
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
  const { matched, response } = await rpcHandler
    .handle(request, {
      prefix: "/rpc",
      context: { capacidadeServico: null, capacidadeTransacao: null },
    })
    .finally(receptor.decidir);
  if (matched) {
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");
    for (const cookie of cookies) headers.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, headers });
  }
  return new Response("Not Found", { status: 404 });
};

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return atenderWorker(request, env);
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
    const resultado = await Effect.runPromise(
      Effect.scoped(consumirMensagem(mensagem, env)),
    );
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
  },
};
