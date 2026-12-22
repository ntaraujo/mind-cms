import {
  marcaAuditoria,
  aplicarMascaramento,
  categoriaDadoPessoalSchema,
  consentimentoIdSchema,
  contrato,
  descreverOrigemVisivel,
  empresaIdSchema,
  FalhaNegacaoAuditada,
  finalidadeConsentimentoSchema,
  pedidoTitularIdSchema,
  privacidadeServicoContrato,
  prazosTitularPadrao,
  registroAuditoriaIdSchema,
  somarDiasPrazoTitular,
  usuarioIdSchema,
  limiteRemocaoTitularMs,
  type CategoriaDadoPessoal,
  type Consentimento,
  type ContextoAutenticado,
  type ContextoInicialServico,
  type ContextoInicialTransacaoTitular,
  verificarConsentimentoCheckinTransacional,
  verificarTitularAtivoTransacional,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type FinalidadeConsentimento,
  type PedidoTitular,
  type RegistroAuditoria,
  type RegistroAuditoriaPlataforma,
  type ResumoPedidoTitular,
  type RemoverTitularCliente,
  type ResolucaoExclusaoTitular,
  type ResolverExclusaoTitular,
} from "@mind/contrato";
import { Cause, Data, Effect, Fiber } from "effect";

import { paginar } from "./paginacao";
import { createRouterClient, implement, ORPCError } from "@orpc/server";
import { criarDefinidoresInternos, type ResolvedorContextos } from "./contexto";
import type { ConteudoEvento, SaidaEventos } from "./saida";
import {
  auditoriaDemoSeguranca,
  contagensMascaramentoDemo,
  criarAuditoriaDemoSegurancaRelativa,
  criarPedidosDemoSegurancaRelativos,
  pedidosDemoSeguranca,
} from "./dados/privacidade";

const alunoDemo = usuarioIdSchema.parse("aluno-privacidade-demo");
const empresaDemo = empresaIdSchema.parse("empresa-privacidade-demo");
const dataDemo = "2026-12-10T12:00:00.000Z";

const pedidoDemo: PedidoTitular = {
  id: pedidoTitularIdSchema.parse("pedido-privacidade-demo"),
  empresaId: empresaDemo,
  usuarioId: alunoDemo,
  tipo: "copia",
  estado: "aberto",
  criadoEm: dataDemo,
  prazoEm: somarDiasPrazoTitular(
    new Date(dataDemo),
    prazosTitularPadrao.copia,
  ).toISOString(),
  atendidoEm: null,
  atendidoPor: null,
};
const projetarConsentimento = (registro: Consentimento) => ({
  id: registro.id,
  empresaId: registro.empresaId,
  usuarioId: registro.usuarioId,
  finalidade: registro.finalidade,
  decisao: registro.decisao,
  registradoEm: registro.registradoEm,
});

const consentimentoDemo: Consentimento = {
  id: consentimentoIdSchema.parse("consentimento-privacidade-demo"),
  empresaId: empresaDemo,
  usuarioId: alunoDemo,
  finalidade: finalidadeConsentimentoSchema.parse("check-in fictício"),
  decisao: "concedido",
  registradoEm: dataDemo,
};
const auditoriaDemo: RegistroAuditoria = {
  id: registroAuditoriaIdSchema.parse("auditoria-privacidade-demo"),
  empresaId: empresaDemo,
  usuarioId: alunoDemo,
  acao: "acesso_negado",
  recurso: "privacidade.lerAuditoria",
  origem: "rota_privacidade",
  ocorridoEm: dataDemo,
};

export const criarProjecaoPedidosPrivacidadeMock = (partida: Date) => ({
  pedidos: new Map(
    [
      pedidoDemo,
      ...pedidosDemoSeguranca,
      ...criarPedidosDemoSegurancaRelativos(partida),
    ].map((pedido) => [pedido.id, pedido]),
  ),
  aprovacoes: new Map<
    PedidoTitular["id"],
    {
      readonly ator: ContextoAutenticado["usuarioId"];
      readonly titular: ContextoAutenticado["usuarioId"];
      readonly venceEm: number;
      readonly confirmada: boolean;
    }
  >(),
});

export type ProjecaoPedidosPrivacidadeMock = ReturnType<
  typeof criarProjecaoPedidosPrivacidadeMock
>;

/** A Identidade não concluiu a remoção do titular; `causa` é a original. */
export class FalhaRemocaoIdentidade extends Data.TaggedError(
  "FalhaRemocaoIdentidade",
)<{ readonly causa: unknown }> {}

/** O prazo da remoção venceu sem a confirmação conjunta. */
export class PrazoRemocaoTitularVencido extends Data.TaggedError(
  "PrazoRemocaoTitularVencido",
)<{ readonly prazoMs: number }> {}

/** A Identidade respondeu sem que a confirmação conjunta tivesse ocorrido. */
export class RemocaoSemConfirmacaoConjunta extends Data.TaggedError(
  "RemocaoSemConfirmacaoConjunta",
)<{ readonly pedidoId: PedidoTitular["id"] }> {}

/** O relator de exclusão falhou ao registrar a falha secundária. */
export class FalhaRelatorExclusao extends Data.TaggedError(
  "FalhaRelatorExclusao",
)<{ readonly causa: unknown }> {}

export const criarMockPrivacidade = (
  resolver: ResolvedorContextos,
  removerTitular: RemoverTitularCliente,
  saida: SaidaEventos,
  empresaExiste: (empresaId: EmpresaId) => Effect.Effect<boolean, unknown>,
  /** Registra o consentimento dentro da transação do titular. */
  executarConsentimento: <E>(
    contexto: ContextoAutenticado,
    registrar: (capacidade: object) => Effect.Effect<Consentimento, E>,
  ) => Effect.Effect<Consentimento, E | Cause.TimeoutError>,
  autenticarTitular: (
    capacidade: object,
  ) => Pick<ContextoAutenticado, "empresaId" | "usuarioId"> | null,
  consumirTitular: (capacidade: object) => boolean,
  celulaExclusao: ReturnType<SaidaEventos["criarCelulaExclusao"]>,
  reportarExclusao: (registro: {
    readonly etapa: "privacidade";
    readonly desfecho: "falhou";
  }) => undefined,
  partida: Date,
) => {
  const rotas = implement(
    contrato.privacidade satisfies import("@mind/contrato").RotasComAuditoriaPropria,
  ).use(({ errors, next }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const contexto = resolver.autenticado();
        if (contexto === null)
          return yield* Effect.fail(errors.NAO_AUTENTICADO());
        return next({ context: contexto });
      }),
    ),
  );
  const pedidos = () => celulaExclusao.valor.privacidade.pedidos;
  const aprovacoes = () => celulaExclusao.valor.privacidade.aprovacoes;
  const falhasSecundarias: {
    readonly pedidoId: PedidoTitular["id"];
    readonly causa: FalhaRemocaoIdentidade | FalhaRelatorExclusao;
  }[] = [];
  const consentimentos = new Map([[consentimentoDemo.id, consentimentoDemo]]);
  const auditoria: (RegistroAuditoria &
    Pick<RegistroAuditoriaPlataforma, "servico" | "fatoId">)[] = [
    auditoriaDemo,
    ...auditoriaDemoSeguranca,
    ...criarAuditoriaDemoSegurancaRelativa(partida),
  ].map((registro) => ({ ...registro, servico: null, fatoId: null }));

  // Contagens por empresa e categoria, como a tabela do servidor: a base
  // fictícia de demonstração mais o que o mock mascarar nesta sessão.
  const contagensMascaramento = new Map<
    EmpresaId,
    Map<CategoriaDadoPessoal, number>
  >();
  const somarMascaramentos = (
    empresaId: EmpresaId,
    contagens: ReadonlyMap<CategoriaDadoPessoal, number>,
  ) => {
    const anteriores = contagensMascaramento.get(empresaId);
    const atuais =
      anteriores === undefined
        ? new Map<CategoriaDadoPessoal, number>()
        : anteriores;
    for (const [categoria, quantidade] of contagens) {
      const anterior = atuais.get(categoria);
      atuais.set(
        categoria,
        anterior === undefined ? quantidade : anterior + quantidade,
      );
    }
    contagensMascaramento.set(empresaId, atuais);
  };
  for (const { empresaId, categoria, quantidade } of contagensMascaramentoDemo)
    somarMascaramentos(empresaId, new Map([[categoria, quantidade]]));
  /** Mascara um texto em nome de uma empresa e conta o que foi tarjado. */
  const mascararNaEmpresa = (empresaId: EmpresaId, texto: string) => {
    const { saida, contagens } = aplicarMascaramento(texto);
    somarMascaramentos(empresaId, contagens);
    return saida;
  };

  const removidos = new Map<
    ContextoAutenticado["empresaId"],
    Set<ContextoAutenticado["usuarioId"]>
  >();

  const consumidos = new Set<EventoDominioId>();
  const consumirAuditoria = (evento: EventoDominio): undefined => {
    if (
      evento.tipo !== "auditoria.registro_solicitado" ||
      consumidos.has(evento.id)
    )
      return;
    consumidos.add(evento.id);
    const usuarioEvento = evento.payload.usuarioId;
    auditoria.push({
      id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
      empresaId: evento.empresa,
      usuarioId:
        usuarioEvento !== null &&
        removidos.get(evento.empresa)?.has(usuarioEvento)
          ? null
          : usuarioEvento,
      acao: evento.payload.acao,
      recurso: evento.payload.recurso,
      origem: usuarioEvento === null ? "evento_chave_api" : "evento_dominio",
      servico: null,
      fatoId: null,
      ocorridoEm: evento.ocorridoEm,
    });
  };
  for (const evento of saida.eventos) consumirAuditoria(evento);

  const auditar = (
    contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
    acao: RegistroAuditoria["acao"],
    recurso: string,
  ) => {
    auditoria.push({
      id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
      empresaId: contexto.empresaId,
      usuarioId: removidos.get(contexto.empresaId)?.has(contexto.usuarioId)
        ? null
        : contexto.usuarioId,
      acao,
      recurso,
      origem: "rota_privacidade",
      servico: null,
      fatoId: null,
      ocorridoEm: new Date().toISOString(),
    });
  };

  const resolverExclusao: ResolverExclusaoTitular = (contexto, pedidoId) =>
    Effect.sync((): ResolucaoExclusaoTitular => {
      const pedido = pedidos().get(pedidoId);
      if (
        !contexto.papeis.includes("plataforma") ||
        pedido?.tipo !== "exclusao" ||
        pedido.empresaId !== contexto.empresaId
      ) {
        return { estado: "invalido" };
      }
      if (pedido.usuarioId === null) return { estado: "ja_confirmado" };
      const aprovacao = aprovacoes().get(pedidoId);
      if (
        aprovacao?.ator !== contexto.usuarioId ||
        aprovacao.titular !== pedido.usuarioId ||
        aprovacao.confirmada ||
        aprovacao.venceEm <= Date.now()
      ) {
        return { estado: "invalido" };
      }
      return { estado: "autorizado", usuarioId: pedido.usuarioId };
    });

  /**
   * O pedido e a aprovação que a sessão de plataforma pode confirmar agora,
   * ou `null`. O preparo só aceita o que esta autorização devolveu.
   */
  const autorizarConfirmacaoExclusao = (
    contexto: ContextoAutenticado,
    pedidoId: PedidoTitular["id"],
    capacidade: object,
  ) => {
    const titular = autenticarTitular(capacidade);
    const pedido = pedidos().get(pedidoId);
    const aprovacao = aprovacoes().get(pedidoId);
    return contexto.papeis.includes("plataforma") &&
      titular !== null &&
      pedido !== undefined &&
      pedido.tipo === "exclusao" &&
      pedido.estado !== "atendido" &&
      pedido.empresaId === contexto.empresaId &&
      titular.empresaId === pedido.empresaId &&
      titular.usuarioId === pedido.usuarioId &&
      aprovacao !== undefined &&
      aprovacao.ator === contexto.usuarioId &&
      aprovacao.titular === titular.usuarioId &&
      !aprovacao.confirmada &&
      aprovacao.venceEm > Date.now()
      ? { pedido, aprovacao }
      : null;
  };

  const prepararConfirmacaoExclusao = (
    {
      pedido,
      aprovacao,
    }: NonNullable<ReturnType<typeof autorizarConfirmacaoExclusao>>,
    agora: Date,
  ) => {
    const anterior = celulaExclusao.valor.privacidade;
    const pedidoId = pedido.id;
    const pedidosAtualizados = new Map(anterior.pedidos);
    const atendido = {
      ...pedido,
      usuarioId: null,
      estado: "atendido",
      atendidoEm: agora.toISOString(),
      atendidoPor: null,
    } satisfies PedidoTitular;
    pedidosAtualizados.set(pedidoId, atendido);
    const aprovacoesAtualizadas = new Map(anterior.aprovacoes);
    aprovacoesAtualizadas.set(pedidoId, { ...aprovacao, confirmada: true });
    return {
      projecao: {
        pedidos: pedidosAtualizados,
        aprovacoes: aprovacoesAtualizadas,
      },
      fato: {
        empresa: atendido.empresaId,
        agora,
        conteudo: {
          tipo: "titular.pedido_atendido",
          payload: {
            pedidoId: atendido.id,
            usuarioId: atendido.usuarioId,
            tipo: atendido.tipo,
            atendidoEm: atendido.atendidoEm,
          },
        } satisfies ConteudoEvento,
      },
    };
  };

  const consumirRemocao = (evento: Extract<EventoDominio, { tipo: "usuario.removido" }>): undefined => {
    const { usuarioId } = evento.payload;
    const anteriores = removidos.get(evento.empresa);
    if (anteriores?.has(usuarioId)) return;
    const empresa =
      anteriores === undefined
        ? new Set<ContextoAutenticado["usuarioId"]>()
        : anteriores;
    empresa.add(usuarioId);
    removidos.set(evento.empresa, empresa);
    for (const [id, registro] of consentimentos) {
      if (
        registro.empresaId === evento.empresa &&
        registro.usuarioId === usuarioId
      )
        consentimentos.delete(id);
    }
    for (const [id, registro] of pedidos()) {
      if (registro.empresaId !== evento.empresa) continue;
      if (registro.usuarioId === usuarioId) {
        aprovacoes().delete(id);
        if (registro.tipo === "exclusao")
          pedidos().set(id, { ...registro, usuarioId: null });
        else pedidos().delete(id);
      } else if (registro.atendidoPor === usuarioId) {
        pedidos().set(id, { ...registro, atendidoPor: null });
      }
    }
    for (const [id, aprovacao] of aprovacoes()) {
      if (
        aprovacao.ator === usuarioId &&
        !aprovacao.confirmada &&
        pedidos().get(id)?.empresaId === evento.empresa
      )
        aprovacoes().delete(id);
    }
    auditoria.forEach((registro, indice) => {
      if (
        registro.empresaId === evento.empresa &&
        registro.usuarioId === usuarioId
      ) {
        auditoria[indice] = { ...registro, usuarioId: null };
      }
    });
    saida.registrar(evento.empresa, new Date(evento.ocorridoEm), {
      tipo: "privacidade.exclusao_solicitada",
      payload: { usuarioId },
    });
  };

  const criarRotaAuditoriaServico = (servico: ResolvedorContextos["servico"]) =>
    criarDefinidoresInternos({ ...resolver, servico })
      .comServico(contrato.privacidade.registrarAuditoriaServico)
      .handler(({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const empresaId = context.fato.empresa;
            if (empresaId === null)
              return yield* Effect.fail(errors.AUDITORIA_SERVICO_SEM_EMPRESA());
            auditoria.push({
              id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
              empresaId,
              usuarioId: null,
              acao: input.acao,
              recurso: input.recurso,
              origem: "servico",
              servico: context.servico,
              fatoId: context.fato.id,
              ocorridoEm: new Date().toISOString(),
            });
          }),
        ),
      );
  const criarRotaMarcadorRecomendacao = (
    servico: ResolvedorContextos["servico"],
  ) =>
    criarDefinidoresInternos({ ...resolver, servico })
      .comServico(privacidadeServicoContrato.marcadorRecomendacao)
      .handler(({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const registrar = criarClienteAuditoriaServico(servico, {
              capacidadeServico: context.capacidadeServico,
            });
            const auditar = (acao: "acesso_negado" | "leitura_sensivel") =>
              Effect.tryPromise({
                try: () =>
                  registrar({
                    acao,
                    recurso:
                      privacidadeServicoContrato.marcadorRecomendacao[
                        marcaAuditoria
                      ].recurso,
                  }),
                catch: (causa) => causa,
              });
            const negar = () => {
              const negacao = errors.SEM_PERMISSAO();
              return auditar("acesso_negado").pipe(
                Effect.mapError(
                  (cause) =>
                    new ORPCError("INTERNAL_SERVER_ERROR", {
                      cause: new FalhaNegacaoAuditada(
                        negacao,
                        new ORPCError("FALHA_AUDITORIA_LOCAL", { cause }),
                      ),
                    }),
                ),
                Effect.andThen(Effect.fail(negacao)),
              );
            };
            if (
              context.servico !== "recomendacao" ||
              (context.fato.tipo !== "matricula.criada" &&
                context.fato.tipo !== "aula.concluida" &&
                context.fato.tipo !== "curso.concluido" &&
                context.fato.tipo !== "trilha.concluida" &&
                context.fato.tipo !== "sinal.recebido" &&
                context.fato.tipo !== "usuario.removido" &&
                context.fato.tipo !== "privacidade.exclusao_solicitada")
            )
              return yield* negar();
            const capacidade = context.capacidadeServico;
            if (capacidade === null) return yield* negar();
            yield* auditar("leitura_sensivel");
            const atual = servico(capacidade);
            if (
              atual === null ||
              atual.servico !== context.servico ||
              atual.fato !== context.fato
            )
              return yield* negar();
            return removidos
              .get(context.fato.empresa)
              ?.has(context.fato.payload.usuarioId)
              ? { situacao: "marcado" as const }
              : { situacao: "nao_marcado" as const };
          }),
        ),
      );

  const apresentarPedido = (pedido: PedidoTitular) => ({
    id: pedido.id,
    empresaId: pedido.empresaId,
    usuarioId: pedido.usuarioId,
    tipo: pedido.tipo,
    estado: pedido.estado,
    criadoEm: pedido.criadoEm,
    prazoEm: pedido.prazoEm,
    atendidoEm: pedido.atendidoEm,
    atendidoPor: pedido.atendidoPor,
  });

  const router = {
    registrarAuditoriaServico: criarRotaAuditoriaServico(resolver.servico),
    mascararTexto: rotas.mascararTexto.handler(({ context, input }) =>
      mascararNaEmpresa(context.empresaId, input.texto),
    ),
    registrarConsentimento: rotas.registrarConsentimento.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executarConsentimento(context, (capacidade) =>
            Effect.gen(function* () {
              const titular = autenticarTitular(capacidade);
              const atual = resolver.autenticado();
              if (
                titular === null ||
                titular.usuarioId !== context.usuarioId ||
                titular.empresaId !== context.empresaId ||
                atual === null ||
                atual.usuarioId !== context.usuarioId ||
                atual.empresaId !== context.empresaId
              )
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              if (removidos.get(context.empresaId)?.has(context.usuarioId)) {
                auditar(
                  context,
                  "acesso_negado",
                  "privacidade.registrarConsentimento",
                );
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              const registro = {
                ...input,
                id: consentimentoIdSchema.parse(crypto.randomUUID()),
                empresaId: context.empresaId,
                usuarioId: context.usuarioId,
                registradoEm: new Date().toISOString(),
              } satisfies Consentimento;
              if (!consumirTitular(capacidade))
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              consentimentos.set(registro.id, registro);
              return projetarConsentimento(registro);
            }),
          ),
        ),
    ),
    criarPedidoTitular: rotas.criarPedidoTitular.handler(
      ({ context, input, errors }) => {
        if (removidos.get(context.empresaId)?.has(context.usuarioId)) {
          auditar(context, "acesso_negado", "privacidade.criarPedidoTitular");
          return Effect.runPromise(Effect.fail(errors.SEM_PERMISSAO()));
        }
        const criadoEm = new Date();
        const pedido = {
          id: pedidoTitularIdSchema.parse(crypto.randomUUID()),
          empresaId: context.empresaId,
          usuarioId: context.usuarioId,
          tipo: input.tipo,
          estado: "aberto",
          criadoEm: criadoEm.toISOString(),
          prazoEm: somarDiasPrazoTitular(
            criadoEm,
            prazosTitularPadrao[input.tipo],
          ).toISOString(),
          atendidoEm: null,
          atendidoPor: null,
        } satisfies PedidoTitular;
        pedidos().set(pedido.id, pedido);
        saida.registrar(context.empresaId, criadoEm, {
          tipo: "titular.pedido_criado",
          payload: {
            pedidoId: pedido.id,
            usuarioId: context.usuarioId,
            tipo: pedido.tipo,
            prazoEm: pedido.prazoEm,
          },
        });
        return apresentarPedido(pedido);
      },
    ),
    atenderPedidoTitular: rotas.atenderPedidoTitular.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const recurso = "privacidade.atenderPedidoTitular";
            if (!context.papeis.includes("plataforma")) {
              auditar(context, "acesso_negado", recurso);
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            auditar(context, "leitura_sensivel", recurso);
            const pedido = pedidos().get(input.pedidoId);
            if (pedido === undefined || pedido.empresaId !== context.empresaId)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (pedido.estado === "atendido")
              return yield* Effect.fail(errors.CONFLITO());
            if (pedido.tipo === "exclusao" && pedido.usuarioId !== null) {
              if (aprovacoes().has(pedido.id))
                return yield* Effect.fail(errors.CONFLITO());
              const aprovacao = {
                ator: context.usuarioId,
                titular: pedido.usuarioId,
                venceEm: Date.now() + limiteRemocaoTitularMs,
                confirmada: false,
              };
              aprovacoes().set(pedido.id, aprovacao);
              const confirmada = () => {
                const atual = aprovacoes().get(pedido.id);
                return (
                  atual !== undefined &&
                  atual.confirmada &&
                  atual.ator === aprovacao.ator &&
                  atual.titular === aprovacao.titular &&
                  atual.venceEm === aprovacao.venceEm
                );
              };
              let confirmacaoObservada = false;
              // A falha do relator é secundária: fica registrada com ela.
              const reportarFalhaPrivacidade = Effect.try({
                try: () =>
                  reportarExclusao({
                    etapa: "privacidade",
                    desfecho: "falhou",
                  }),
                catch: (causa) => new FalhaRelatorExclusao({ causa }),
              }).pipe(
                Effect.catch((causa) =>
                  Effect.sync(() => {
                    falhasSecundarias.push({ pedidoId: pedido.id, causa });
                  }),
                ),
              );
              // Depois da confirmação conjunta, a falha da Identidade é
              // secundária: não desfaz a exclusão, fica registrada e auditada.
              const remocao = Effect.tryPromise({
                try: () => removerTitular({ pedidoId: pedido.id }),
                catch: (causa) => new FalhaRemocaoIdentidade({ causa }),
              }).pipe(
                Effect.asVoid,
                Effect.catch((falha) =>
                  !confirmacaoObservada && !confirmada()
                    ? Effect.fail(falha)
                    : Effect.sync(() => {
                        falhasSecundarias.push({
                          pedidoId: pedido.id,
                          causa: falha,
                        });
                      }).pipe(
                        Effect.andThen(reportarFalhaPrivacidade),
                        Effect.andThen(
                          Effect.sync(() =>
                            auditar(
                              context,
                              "falha_remocao",
                              "privacidade.remocao.falha",
                            ),
                          ),
                        ),
                      ),
                ),
              );
              // No prazo, a confirmação conjunta já ocorrida basta.
              const prazo = Effect.sleep(limiteRemocaoTitularMs).pipe(
                Effect.andThen(
                  Effect.suspend(() => {
                    if (confirmada()) return Effect.void;
                    if (aprovacoes().get(pedido.id) === aprovacao)
                      aprovacoes().delete(pedido.id);
                    return Effect.fail(
                      new PrazoRemocaoTitularVencido({
                        prazoMs: limiteRemocaoTitularMs,
                      }),
                    );
                  }),
                ),
              );
              yield* Effect.gen(function* () {
                // A remoção segue sozinha mesmo se o prazo decidir antes,
                // para que uma falha tardia ainda fique registrada.
                const fibra = yield* Effect.forkDetach(Effect.result(remocao));
                yield* Effect.raceFirst(
                  Fiber.join(fibra).pipe(Effect.flatMap(Effect.fromResult)),
                  prazo,
                );
                if (!confirmada())
                  return yield* Effect.fail(
                    new RemocaoSemConfirmacaoConjunta({ pedidoId: pedido.id }),
                  );
                confirmacaoObservada = true;
              }).pipe(
                Effect.tapError((causa) =>
                  Effect.sync(() =>
                    auditar(
                      context,
                      "falha_remocao",
                      causa instanceof PrazoRemocaoTitularVencido
                        ? "privacidade.remocao.prazo"
                        : "privacidade.remocao.falha",
                    ),
                  ),
                ),
                Effect.mapError((causa) =>
                  errors.FALHA_REMOCAO_TITULAR({ cause: causa }),
                ),
                Effect.ensuring(
                  Effect.sync(() => {
                    const atual = aprovacoes().get(pedido.id);
                    if (atual === aprovacao || confirmada())
                      aprovacoes().delete(pedido.id);
                  }),
                ),
              );
              const confirmado = pedidos().get(pedido.id);
              if (
                confirmado === undefined ||
                confirmado.estado !== "atendido" ||
                confirmado.atendidoEm === null
              )
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              return apresentarPedido(confirmado);
            }
            const atual = pedidos().get(input.pedidoId);
            if (atual === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (atual.estado === "atendido")
              return yield* Effect.fail(errors.CONFLITO());
            const agora = new Date();
            const novo = {
              ...atual,
              usuarioId: atual.tipo === "exclusao" ? null : atual.usuarioId,
              estado: "atendido",
              atendidoEm: agora.toISOString(),
              atendidoPor: atual.tipo === "exclusao" ? null : context.usuarioId,
            } satisfies PedidoTitular;
            pedidos().set(novo.id, novo);
            saida.registrar(novo.empresaId, agora, {
              tipo: "titular.pedido_atendido",
              payload: {
                pedidoId: novo.id,
                usuarioId: novo.usuarioId,
                tipo: novo.tipo,
                atendidoEm: novo.atendidoEm,
              },
            });
            return apresentarPedido(novo);
          }),
        ),
    ),
    listarPedidosTitular: rotas.listarPedidosTitular.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const recurso = "privacidade.listarPedidosTitular";
            if (!context.papeis.includes("plataforma")) {
              auditar(context, "acesso_negado", recurso);
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            auditar(context, "leitura_sensivel", recurso);
            const pedidosVisiveis: readonly ResumoPedidoTitular[] = [
              ...pedidos().values(),
            ]
              .filter(
                (pedido) =>
                  pedido.empresaId === context.empresaId &&
                  (input.estado === null || pedido.estado === input.estado),
              )
              .sort(
                (a, b) =>
                  b.criadoEm.localeCompare(a.criadoEm) ||
                  b.id.localeCompare(a.id),
              )
              .map(
                ({
                  id,
                  empresaId,
                  tipo,
                  estado,
                  criadoEm,
                  prazoEm,
                  atendidoEm,
                }) => ({
                  id,
                  empresaId,
                  tipo,
                  estado,
                  criadoEm,
                  prazoEm,
                  atendidoEm,
                }),
              );
            return { pedidos: pedidosVisiveis };
          }),
        ),
    ),
    lerAuditoria: rotas.lerAuditoria.handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const recurso = "privacidade.lerAuditoria";
          if (!context.papeis.includes("plataforma")) {
            auditar(context, "acesso_negado", recurso);
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const existe = yield* empresaExiste(input.empresaId).pipe(
            Effect.mapError((cause) =>
              errors.AUDITORIA_INDISPONIVEL({ cause }),
            ),
          );
          if (!existe) {
            auditar(context, "acesso_negado", recurso);
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          }
          auditar(
            { ...context, empresaId: input.empresaId },
            "leitura_sensivel",
            recurso,
          );
          return {
            registros: auditoria
              .filter((registro) => registro.empresaId === input.empresaId)
              .sort(
                (a, b) =>
                  b.ocorridoEm.localeCompare(a.ocorridoEm) ||
                  b.id.localeCompare(a.id),
              )
              .map(
                ({
                  id,
                  empresaId,
                  acao,
                  recurso,
                  origem,
                  servico,
                  fatoId,
                  ocorridoEm,
                }) => ({
                  id,
                  empresaId,
                  acao,
                  recurso,
                  origem,
                  servico,
                  fatoId,
                  ocorridoEm,
                }),
              ),
          };
        }),
      ),
    ),
    contagensMascaramento: rotas.contagensMascaramento.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const recurso = "privacidade.contagensMascaramento";
            if (!context.papeis.includes("plataforma")) {
              auditar(context, "acesso_negado", recurso);
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const existe = yield* empresaExiste(input.empresaId).pipe(
              Effect.mapError((cause) =>
                errors.MASCARAMENTOS_INDISPONIVEIS({ cause }),
              ),
            );
            if (!existe) {
              auditar(context, "acesso_negado", recurso);
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            }
            auditar(
              { empresaId: input.empresaId, usuarioId: context.usuarioId },
              "leitura_sensivel",
              recurso,
            );
            // Categoria sem contagem nunca foi mascarada nesta empresa: zero.
            const daEmpresa = contagensMascaramento.get(input.empresaId);
            return {
              contagens: categoriaDadoPessoalSchema.options.map((categoria) => {
                const quantidade = daEmpresa?.get(categoria);
                return {
                  categoria,
                  quantidade: quantidade === undefined ? 0 : quantidade,
                };
              }),
            };
          }),
        ),
    ),
    explicarItem: rotas.explicarItem.handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
    minhaPrivacidade: rotas.minhaPrivacidade.handler(({ context }) => {
      auditar(context, "leitura_sensivel", "privacidade.minhaPrivacidade");
      const doTitular = (item: Consentimento) =>
        item.usuarioId === context.usuarioId &&
        item.empresaId === context.empresaId;
      const ultimas = new Map<FinalidadeConsentimento, Consentimento>();
      const decisoes = [...consentimentos.values()].filter(doTitular).reverse();
      for (const decisao of decisoes) {
        if (ultimas.has(decisao.finalidade)) continue;
        ultimas.set(decisao.finalidade, projetarConsentimento(decisao));
      }
      return {
        consentimentos: [...ultimas.values()].map(projetarConsentimento),
      };
    }),
    meusPedidos: rotas.meusPedidos.handler(({ context, input }) => {
      auditar(context, "leitura_sensivel", "privacidade.meusPedidos");
      return paginar(
        [...pedidos().values()]
          .filter(
            (item) =>
              item.usuarioId === context.usuarioId &&
              item.empresaId === context.empresaId,
          )
          .map(apresentarPedido),
        (pedido) => ({ instante: pedido.criadoEm, id: pedido.id }),
        input,
      );
    }),
  };
  const criarRotaTitularAtivo = (
    autenticar: (
      capacidade: object,
    ) => Pick<ContextoAutenticado, "empresaId" | "usuarioId"> | null,
  ) =>
    implement(verificarTitularAtivoTransacional)
      .$context<ContextoInicialTransacaoTitular>()
      .handler(({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const titular =
              context.capacidadeTransacao === null
                ? null
                : autenticar(context.capacidadeTransacao);
            if (titular === null)
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            return !removidos.get(titular.empresaId)?.has(titular.usuarioId);
          }),
        ),
      );
  const criarRotaConsentimentoCheckin = (
    autenticar: (
      capacidade: object,
    ) => Pick<ContextoAutenticado, "empresaId" | "usuarioId"> | null,
  ) =>
    implement(verificarConsentimentoCheckinTransacional)
      .$context<ContextoInicialTransacaoTitular>()
      .use(({ context, errors, next }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const titular =
              context.capacidadeTransacao === null
                ? null
                : autenticar(context.capacidadeTransacao);
            if (titular === null)
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            return next({ context: titular });
          }),
        ),
      )
      .handler(({ context, input }) => {
        if (removidos.get(context.empresaId)?.has(context.usuarioId))
          return false;
        const decisao = [...consentimentos.values()]
          .reverse()
          .find(
            (item) =>
              item.empresaId === context.empresaId &&
              item.usuarioId === context.usuarioId &&
              item.finalidade === "checkin_bem_estar",
          );
        return (
          decisao !== undefined &&
          decisao.id === input.consentimentoId &&
          decisao.decisao === "concedido"
        );
      });
  const criarClienteAuditoriaServico = (
    servico: ResolvedorContextos["servico"],
    contexto: ContextoInicialServico,
  ) =>
    createRouterClient(criarRotaAuditoriaServico(servico), {
      context: contexto,
    });
  return {
    consumirAuditoria,
    consumirRemocao,
    router,
    mascararNaEmpresa,
    resolverExclusao,
    autorizarConfirmacaoExclusao,
    prepararConfirmacaoExclusao,
    falhasSecundarias: () => falhasSecundarias.slice(),
    criarRotaConsentimentoCheckin,
    criarRotaTitularAtivo,
    criarRotaAuditoriaServico,
    criarRotaMarcadorRecomendacao,
    criarClienteAuditoriaServico,
  };
};
