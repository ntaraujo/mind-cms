import {
  aplicarMascaramento,
  consentimentoIdSchema,
  contrato,
  descreverOrigemVisivel,
  empresaIdSchema,
  finalidadeCheckinBemEstar,
  finalidadeConsentimentoSchema,
  pedidoTitularIdSchema,
  prazosTitularPadrao,
  registroAuditoriaIdSchema,
  somarDiasPrazoTitular,
  usuarioIdSchema,
  verificarConsentimentoCheckinTransacional,
  limiteRemocaoTitularMs,
  type Consentimento,
  type ContextoAutenticado,
  type ContextoInicialTransacaoTitular,
  type EmpresaId,
  type EventoDominioId,
  type FinalidadeConsentimento,
  type PedidoTitular,
  type RegistroAuditoria,
  type ResumoPedidoTitular,
  type RemoverTitularCliente,
  type ResolverExclusaoTitular,
} from "@mind/contrato";

import { implement } from "@orpc/server";
import type { ResolvedorContextos } from "./contexto";
import type { SaidaEventos } from "./saida";
import {
  auditoriaDemoSeguranca,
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

export const criarMockPrivacidade = (
  resolver: ResolvedorContextos,
  removerTitular: RemoverTitularCliente,
  saida: SaidaEventos,
  empresaExiste: (empresaId: EmpresaId) => Promise<boolean>,
) => {
  const rotas = implement(contrato.privacidade).use(({ errors, next }) => {
    const contexto = resolver.autenticado();
    if (contexto === null) throw errors.NAO_AUTENTICADO();
    return next({ context: contexto });
  });
  const pedidos = new Map(
    [pedidoDemo, ...pedidosDemoSeguranca].map((pedido) => [pedido.id, pedido]),
  );
  const aprovacoes = new Map<
    PedidoTitular["id"],
    {
      readonly ator: ContextoAutenticado["usuarioId"];
      readonly venceEm: number;
    }
  >();
  const consentimentos = new Map([[consentimentoDemo.id, consentimentoDemo]]);
  const auditoria = [auditoriaDemo, ...auditoriaDemoSeguranca];

  const removidos = new Map<
    ContextoAutenticado["empresaId"],
    Set<ContextoAutenticado["usuarioId"]>
  >();

  const consumidos = new Set<EventoDominioId>();
  const consumirAuditoria: Parameters<SaidaEventos["ouvir"]>[0] = (evento) => {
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
      ocorridoEm: evento.ocorridoEm,
    });
  };
  for (const evento of saida.eventos) consumirAuditoria(evento);
  saida.ouvir(consumirAuditoria);

  const auditar = (
    contexto: ContextoAutenticado,
    acao: RegistroAuditoria["acao"],
    recurso: string,
  ) => {
    auditoria.push({
      id: registroAuditoriaIdSchema.parse(crypto.randomUUID()),
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      acao,
      recurso,
      origem: "rota_privacidade",
      ocorridoEm: new Date().toISOString(),
    });
  };

  const resolverExclusao: ResolverExclusaoTitular = async (
    contexto,
    pedidoId,
  ) => {
    const pedido = pedidos.get(pedidoId);
    if (
      !contexto.papeis.includes("plataforma") ||
      pedido?.tipo !== "exclusao" ||
      pedido.empresaId !== contexto.empresaId
    ) {
      return { estado: "invalido" };
    }
    if (pedido.usuarioId === null) return { estado: "ja_confirmado" };
    const aprovacao = aprovacoes.get(pedidoId);
    if (
      aprovacao?.ator !== contexto.usuarioId ||
      aprovacao.venceEm <= Date.now()
    ) {
      return { estado: "invalido" };
    }
    return { estado: "autorizado", usuarioId: pedido.usuarioId };
  };

  saida.ouvir((evento) => {
    if (evento.tipo !== "usuario.removido") return;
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
    for (const [id, registro] of pedidos) {
      if (registro.empresaId !== evento.empresa) continue;
      if (registro.usuarioId === usuarioId) {
        aprovacoes.delete(id);
        if (registro.tipo === "exclusao")
          pedidos.set(id, { ...registro, usuarioId: null });
        else pedidos.delete(id);
      } else if (registro.atendidoPor === usuarioId) {
        pedidos.set(id, { ...registro, atendidoPor: null });
      }
    }
    for (const [id, aprovacao] of aprovacoes) {
      if (
        aprovacao.ator === usuarioId &&
        pedidos.get(id)?.empresaId === evento.empresa
      )
        aprovacoes.delete(id);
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
  });

  const router = {
    mascararTexto: rotas.mascararTexto.handler(
      ({ input }) => aplicarMascaramento(input.texto).saida,
    ),
    registrarConsentimento: rotas.registrarConsentimento.handler(
      ({ context, input, errors }) => {
        if (removidos.get(context.empresaId)?.has(context.usuarioId))
          throw errors.SEM_PERMISSAO();
        const registro = {
          ...input,
          id: consentimentoIdSchema.parse(crypto.randomUUID()),
          empresaId: context.empresaId,
          usuarioId: context.usuarioId,
          registradoEm: new Date().toISOString(),
        } satisfies Consentimento;
        consentimentos.set(registro.id, registro);
        return registro;
      },
    ),
    criarPedidoTitular: rotas.criarPedidoTitular.handler(
      ({ context, input }) => {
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
        pedidos.set(pedido.id, pedido);
        saida.registrar(context.empresaId, criadoEm, {
          tipo: "titular.pedido_criado",
          payload: {
            pedidoId: pedido.id,
            usuarioId: context.usuarioId,
            tipo: pedido.tipo,
            prazoEm: pedido.prazoEm,
          },
        });
        return pedido;
      },
    ),
    atenderPedidoTitular: rotas.atenderPedidoTitular.handler(
      async ({ context, input, errors }) => {
        const recurso = "privacidade.atenderPedidoTitular";
        if (!context.papeis.includes("plataforma")) {
          auditar(context, "acesso_negado", recurso);
          throw errors.SEM_PERMISSAO();
        }
        auditar(context, "leitura_sensivel", recurso);
        const pedido = pedidos.get(input.pedidoId);
        if (pedido === undefined || pedido.empresaId !== context.empresaId) {
          throw errors.NAO_ENCONTRADO();
        }
        if (pedido.estado === "atendido") throw errors.CONFLITO();
        if (pedido.tipo === "exclusao" && pedido.usuarioId !== null) {
          const aprovacao = {
            ator: context.usuarioId,
            venceEm: Date.now() + limiteRemocaoTitularMs,
          };
          aprovacoes.set(pedido.id, aprovacao);
          let temporizador: ReturnType<typeof setTimeout> | undefined;
          const prazo = new Error("Prazo da remoção vencido");
          try {
            await Promise.race([
              removerTitular({ pedidoId: pedido.id }),
              new Promise<never>((_, rejeitar) => {
                temporizador = setTimeout(
                  () => rejeitar(prazo),
                  limiteRemocaoTitularMs,
                );
              }),
            ]);
          } catch (erro) {
            const causa: Error =
              erro instanceof Error
                ? erro
                : new Error("Falha de Identidade", { cause: erro });
            auditar(
              context,
              "falha_remocao",
              causa === prazo
                ? "privacidade.remocao.prazo"
                : "privacidade.remocao.falha",
            );
            throw errors.FALHA_REMOCAO_TITULAR({ cause: causa });
          } finally {
            if (temporizador !== undefined) clearTimeout(temporizador);
            if (aprovacoes.get(pedido.id) === aprovacao)
              aprovacoes.delete(pedido.id);
          }
        }
        const atual = pedidos.get(input.pedidoId);
        if (atual === undefined) throw errors.NAO_ENCONTRADO();
        if (atual.estado === "atendido") throw errors.CONFLITO();
        const agora = new Date();
        const novo = {
          ...atual,
          usuarioId: atual.tipo === "exclusao" ? null : atual.usuarioId,
          estado: "atendido",
          atendidoEm: agora.toISOString(),
          atendidoPor: atual.tipo === "exclusao" ? null : context.usuarioId,
        } satisfies PedidoTitular;
        pedidos.set(novo.id, novo);
        saida.registrar(novo.empresaId, agora, {
          tipo: "titular.pedido_atendido",
          payload: {
            pedidoId: novo.id,
            usuarioId: novo.usuarioId,
            tipo: novo.tipo,
            atendidoEm: novo.atendidoEm,
          },
        });
        return novo;
      },
    ),
    listarPedidosTitular: rotas.listarPedidosTitular.handler(
      ({ context, input, errors }) => {
        const recurso = "privacidade.listarPedidosTitular";
        if (!context.papeis.includes("plataforma")) {
          auditar(context, "acesso_negado", recurso);
          throw errors.SEM_PERMISSAO();
        }
        auditar(context, "leitura_sensivel", recurso);
        const pedidosVisiveis: readonly ResumoPedidoTitular[] = [
          ...pedidos.values(),
        ]
          .filter(
            (pedido) =>
              pedido.empresaId === context.empresaId &&
              (input.estado === null || pedido.estado === input.estado),
          )
          .sort(
            (a, b) =>
              b.criadoEm.localeCompare(a.criadoEm) || b.id.localeCompare(a.id),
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
      },
    ),
    lerAuditoria: rotas.lerAuditoria.handler(
      async ({ context, input, errors }) => {
        const recurso = "privacidade.lerAuditoria";
        if (!context.papeis.includes("plataforma")) {
          auditar(context, "acesso_negado", recurso);
          throw errors.SEM_PERMISSAO();
        }
        let existe: boolean;
        try {
          existe = await empresaExiste(input.empresaId);
        } catch (cause) {
          throw errors.AUDITORIA_INDISPONIVEL({ cause });
        }
        if (!existe) {
          auditar(context, "acesso_negado", recurso);
          throw errors.NAO_ENCONTRADO();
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
            .map(({ id, empresaId, acao, recurso, origem, ocorridoEm }) => ({
              id,
              empresaId,
              acao,
              recurso,
              origem,
              ocorridoEm,
            })),
        };
      },
    ),
    explicarItem: rotas.explicarItem.handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
    minhaPrivacidade: rotas.minhaPrivacidade.handler(({ context }) => {
      auditar(context, "leitura_sensivel", "privacidade.minhaPrivacidade");
      const doTitular = (item: Consentimento | PedidoTitular) =>
        item.usuarioId === context.usuarioId &&
        item.empresaId === context.empresaId;
      const ultimas = new Map<FinalidadeConsentimento, Consentimento>();
      const decisoes = [...consentimentos.values()].filter(doTitular).reverse();
      for (const decisao of decisoes) {
        if (ultimas.has(decisao.finalidade)) continue;
        ultimas.set(decisao.finalidade, decisao);
      }
      return {
        consentimentos: [...ultimas.values()],
        pedidos: [...pedidos.values()]
          .filter(doTitular)
          .sort(
            (a, b) =>
              b.criadoEm.localeCompare(a.criadoEm) || b.id.localeCompare(a.id),
          ),
      };
    }),
  };
  const criarRotaConsentimentoCheckin = (
    autenticar: (
      capacidade: object,
    ) => Pick<ContextoAutenticado, "empresaId" | "usuarioId"> | null,
  ) =>
    implement(verificarConsentimentoCheckinTransacional)
      .$context<ContextoInicialTransacaoTitular>()
      .use(({ context, errors, next }) => {
        if (context.capacidadeTransacao === null)
          throw errors.NAO_AUTENTICADO();
        const titular = autenticar(context.capacidadeTransacao);
        if (titular === null) throw errors.NAO_AUTENTICADO();
        return next({ context: titular });
      })
      .handler(({ context, input }) => {
        if (removidos.get(context.empresaId)?.has(context.usuarioId))
          return false;
        const decisao = [...consentimentos.values()]
          .reverse()
          .find(
            (item) =>
              item.empresaId === context.empresaId &&
              item.usuarioId === context.usuarioId &&
              item.finalidade === finalidadeCheckinBemEstar,
          );
        return (
          decisao !== undefined &&
          decisao.id === input.consentimentoId &&
          decisao.decisao === "concedido"
        );
      });
  return { router, resolverExclusao, criarRotaConsentimentoCheckin };
};
