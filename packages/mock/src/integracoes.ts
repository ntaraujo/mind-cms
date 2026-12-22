import {
  destinoWebhookIdSchema,
  entregaWebhookIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  integracoesContrato,
  marcaAuditoria,
  integracoesEscoposApi,
  type CredencialGestao,
  type DestinoWebhook,
  type EmpresaId,
  type EntregaWebhook,
  type EventoDaEmpresa,
  type UsuarioId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

interface RegistroDestino {
  readonly empresaId: EmpresaId;
  readonly destino: DestinoWebhook;
  readonly entregas: readonly EntregaWebhook[];
}

/** Demonstra somente gestão e leitura de histórico; nunca envia webhooks. */
export const criarMockIntegracoes = (
  { autenticada, comChaveApi, comSessaoOuChaveApi }: Definidores,
  saida: Pick<SaidaEventos, "registrar">,
) => {
  const registrarNegacao = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId | null,
    recurso: string,
  ) =>
    saida.registrar(empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId,
        acao: "acesso_negado",
        recurso,
      },
    });
  const autorizar = (
    credencial: CredencialGestao,
    escopo: "ler" | "gerenciar",
    recurso: string,
  ) => {
    if (credencial.tipo === "chave-api") {
      if (credencial.contexto.escopos.includes(integracoesEscoposApi[escopo]))
        return true;
      registrarNegacao(credencial.contexto.empresaId, null, recurso);
      return false;
    }
    if (credencial.contexto.papeis.includes("admin")) return true;
    registrarNegacao(
      credencial.contexto.empresaId,
      credencial.contexto.usuarioId,
      recurso,
    );
    return false;
  };
  const registrarDestinoInexistente = (
    credencial: CredencialGestao,
    recurso: string,
  ) => {
    const usuarioId =
      credencial.tipo === "sessao" ? credencial.contexto.usuarioId : null;
    registrarNegacao(credencial.contexto.empresaId, usuarioId, recurso);
  };
  const minuto = 60_000;
  const agora = Date.now();
  const minutosAtras = (quantos: number) =>
    new Date(agora - quantos * minuto).toISOString();

  const destinoDemo: DestinoWebhook = {
    id: destinoWebhookIdSchema.parse("08d4b8e4-a47d-4bcc-9fac-bca1bb6ec49b"),
    url: "https://integracao.example.invalid/webhooks/mind",
    eventos: ["matricula.criada", "presenca.registrada"],
    criadoEm: minutosAtras(120),
  };

  const destinos = new Map<DestinoWebhook["id"], RegistroDestino>([
    [
      destinoDemo.id,
      {
        empresaId: empresaIdSchema.parse("empresa-lumen"),
        destino: destinoDemo,
        entregas: [
          {
            id: entregaWebhookIdSchema.parse(
              "e428a947-9df1-4b96-bd85-8c35b9151afc",
            ),
            eventoId: eventoDominioIdSchema.parse("evento-demo-presenca-1"),
            tipo: "presenca.registrada",
            situacao: "falhou",
            tentativas: 3,
            ultimaTentativaEm: minutosAtras(15),
            codigoResposta: 503,
            historicoTentativas: [
              {
                numero: 1,
                iniciadaEm: minutosAtras(17),
                finalizadaEm: minutosAtras(17),
                resultado: "transporte",
                codigoResposta: null,
              },
              {
                numero: 2,
                iniciadaEm: minutosAtras(16),
                finalizadaEm: minutosAtras(16),
                resultado: "transporte",
                codigoResposta: null,
              },
              {
                numero: 3,
                iniciadaEm: minutosAtras(15),
                finalizadaEm: minutosAtras(15),
                resultado: "http_falha_liberacao",
                codigoResposta: 503,
              },
            ],
          },
          {
            id: entregaWebhookIdSchema.parse(
              "61a8201c-bfc2-462c-9a4b-ba0072b3ff06",
            ),
            eventoId: eventoDominioIdSchema.parse("evento-demo-matricula-1"),
            tipo: "matricula.criada",
            situacao: "entregue",
            tentativas: 1,
            ultimaTentativaEm: minutosAtras(45),
            codigoResposta: 204,
            historicoTentativas: [
              {
                numero: 1,
                iniciadaEm: minutosAtras(45),
                finalizadaEm: minutosAtras(45),
                resultado: "entregue_falha_liberacao",
                codigoResposta: 204,
              },
            ],
          },
        ],
      },
    ],
  ]);

  const proprio = (empresaId: EmpresaId, id: DestinoWebhook["id"]) => {
    const registro = destinos.get(id);
    return registro?.empresaId === empresaId ? registro : undefined;
  };

  const sinais: {
    empresaId: EmpresaId;
    payload: Extract<EventoDaEmpresa, { tipo: "sinal.recebido" }>["payload"];
  }[] = [];
  const rotas = integracoesContrato;
  return {
    receberSinal: comChaveApi(rotas.receberSinal).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.escopos.includes(integracoesEscoposApi.sinais)) {
              registrarNegacao(
                context.empresaId,
                null,
                integracoesContrato.receberSinal[marcaAuditoria].recurso,
              );
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const payload: Extract<
              EventoDaEmpresa,
              { tipo: "sinal.recebido" }
            >["payload"] = {
              ...input,
              origem: { tipo: "integracao", chaveApiId: context.chaveApiId },
            };
            sinais.push({ empresaId: context.empresaId, payload });
            const recebido = saida.registrar(context.empresaId, new Date(), {
              tipo: "sinal.recebido",
              payload,
            });
            return { eventoId: recebido.evento.id };
          }),
        ),
    ),

    destinos: {
      listar: comSessaoOuChaveApi(rotas.destinos.listar).handler(
        ({ context: { credencial }, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (
                !autorizar(
                  credencial,
                  "ler",
                  integracoesContrato.destinos.listar[marcaAuditoria].recurso,
                )
              ) {
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              return [...destinos.values()]
                .filter(
                  ({ empresaId }) =>
                    empresaId === credencial.contexto.empresaId,
                )
                .map(({ destino }) => destino)
                .sort(
                  (a, b) =>
                    b.criadoEm.localeCompare(a.criadoEm) ||
                    a.id.localeCompare(b.id),
                );
            }),
          ),
      ),
      cadastrar: autenticada(rotas.destinos.cadastrar).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!context.papeis.includes("admin")) {
                registrarNegacao(
                  context.empresaId,
                  context.usuarioId,
                  integracoesContrato.destinos.cadastrar[marcaAuditoria]
                    .recurso,
                );
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              const destino: DestinoWebhook = {
                id: destinoWebhookIdSchema.parse(crypto.randomUUID()),
                url: input.url,
                eventos: [
                  ...new Set<DestinoWebhook["eventos"][number]>(input.eventos),
                ],
                criadoEm: new Date().toISOString(),
              };
              // O mock valida a entrada, mas nunca retém a chave: não entrega webhooks.
              destinos.set(destino.id, {
                empresaId: context.empresaId,
                destino,
                entregas: [],
              });
              return destino;
            }),
          ),
      ),
      rotacionarSegredo: autenticada(rotas.destinos.rotacionarSegredo).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const recurso =
                integracoesContrato.destinos.rotacionarSegredo[marcaAuditoria]
                  .recurso;
              if (!context.papeis.includes("admin")) {
                registrarNegacao(context.empresaId, context.usuarioId, recurso);
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              const registro = proprio(context.empresaId, input.destinoId);
              if (registro === undefined) {
                registrarNegacao(context.empresaId, context.usuarioId, recurso);
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              }
              return registro.destino;
            }),
          ),
      ),
      alterarEventos: comSessaoOuChaveApi(
        rotas.destinos.alterarEventos,
      ).handler(({ context: { credencial }, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (
              !autorizar(
                credencial,
                "gerenciar",
                integracoesContrato.destinos.alterarEventos[marcaAuditoria]
                  .recurso,
              )
            ) {
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const registro = proprio(
              credencial.contexto.empresaId,
              input.destinoId,
            );
            if (registro === undefined) {
              registrarDestinoInexistente(
                credencial,
                integracoesContrato.destinos.alterarEventos[marcaAuditoria]
                  .recurso,
              );
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            }
            const destino = {
              ...registro.destino,
              eventos: [
                ...new Set<DestinoWebhook["eventos"][number]>(input.eventos),
              ],
            };
            destinos.set(destino.id, { ...registro, destino });
            return destino;
          }),
        ),
      ),
      remover: comSessaoOuChaveApi(rotas.destinos.remover).handler(
        ({ context: { credencial }, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (
                !autorizar(
                  credencial,
                  "gerenciar",
                  integracoesContrato.destinos.remover[marcaAuditoria].recurso,
                )
              ) {
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              const registro = proprio(
                credencial.contexto.empresaId,
                input.destinoId,
              );
              if (registro === undefined) {
                registrarDestinoInexistente(
                  credencial,
                  integracoesContrato.destinos.remover[marcaAuditoria].recurso,
                );
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              }
              destinos.delete(input.destinoId);
              return registro.destino;
            }),
          ),
      ),
    },
    entregas: comSessaoOuChaveApi(rotas.entregas).handler(
      ({ context: { credencial }, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (
              !autorizar(
                credencial,
                "ler",
                integracoesContrato.entregas[marcaAuditoria].recurso,
              )
            ) {
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const registro = proprio(
              credencial.contexto.empresaId,
              input.destinoId,
            );
            if (registro === undefined) {
              registrarDestinoInexistente(
                credencial,
                integracoesContrato.entregas[marcaAuditoria].recurso,
              );
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            }
            return registro.entregas;
          }),
        ),
    ),
  };
};
