import {
  aplicarMascaramento,
  consentimentoIdSchema,
  contrato,
  descreverOrigemVisivel,
  empresaIdSchema,
  finalidadeConsentimentoSchema,
  pedidoTitularIdSchema,
  prazosTitularPadrao,
  registroAuditoriaIdSchema,
  somarDiasPrazoTitular,
  usuarioIdSchema,
  type AcaoAuditoria,
  type Consentimento,
  type ContextoAutenticado,
  type PedidoTitular,
  type RegistroAuditoria,
  type RemoverTitularCliente,
  type ResolverExclusaoTitular,
} from "@mind/contrato";

import { implement } from "@orpc/server";
import type { ResolvedorContextos } from "./contexto";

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
) => {
  const rotas = implement(contrato.privacidade).use(({ errors, next }) => {
    const contexto = resolver.autenticado();
    if (contexto === null) throw errors.NAO_AUTENTICADO();
    return next({ context: contexto });
  });
  const pedidos = new Map([[pedidoDemo.id, pedidoDemo]]);
  const aprovacoes = new Map<
    PedidoTitular["id"],
    ContextoAutenticado["usuarioId"]
  >();
  const consentimentos = new Map([[consentimentoDemo.id, consentimentoDemo]]);
  const auditoria = [auditoriaDemo];

  const auditar = (
    contexto: ContextoAutenticado,
    acao: AcaoAuditoria,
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
    if (!contexto.papeis.includes("plataforma")) {
      auditar(contexto, "acesso_negado", "privacidade.verificarPedidoExclusao");
      return { estado: "invalido" };
    }
    auditar(
      contexto,
      "leitura_sensivel",
      "privacidade.verificarPedidoExclusao",
    );
    const pedido = pedidos.get(pedidoId);
    if (
      pedido?.tipo !== "exclusao" ||
      pedido.empresaId !== contexto.empresaId
    ) {
      return { estado: "invalido" };
    }
    if (pedido.usuarioId === null) return { estado: "ja_confirmado" };
    return aprovacoes.get(pedidoId) === contexto.usuarioId
      ? { estado: "autorizado", usuarioId: pedido.usuarioId }
      : { estado: "invalido" };
  };

  const router = {
    mascararTexto: rotas.mascararTexto.handler(
      ({ input }) => aplicarMascaramento(input.texto).saida,
    ),
    registrarConsentimento: rotas.registrarConsentimento.handler(
      ({ context, input }) => {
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
          aprovacoes.set(pedido.id, context.usuarioId);
          await removerTitular({ pedidoId: pedido.id }).catch(
            (cause: unknown) => {
              throw errors.FALHA_REMOCAO_TITULAR({ cause });
            },
          );
        }
        const atual = pedidos.get(input.pedidoId);
        if (atual === undefined) throw errors.NAO_ENCONTRADO();
        if (atual.estado === "atendido") throw errors.CONFLITO();
        const novo = {
          ...atual,
          usuarioId: atual.tipo === "exclusao" ? null : atual.usuarioId,
          estado: "atendido",
          atendidoEm: new Date().toISOString(),
          atendidoPor: atual.tipo === "exclusao" ? null : context.usuarioId,
        } satisfies PedidoTitular;
        pedidos.set(novo.id, novo);
        aprovacoes.delete(novo.id);
        return novo;
      },
    ),
    lerAuditoria: rotas.lerAuditoria.handler(({ context, errors }) => {
      const recurso = "privacidade.lerAuditoria";
      if (!context.papeis.includes("plataforma")) {
        auditar(context, "acesso_negado", recurso);
        throw errors.SEM_PERMISSAO();
      }
      auditar(context, "leitura_sensivel", recurso);
      return {
        registros: auditoria
          .filter((registro) => registro.empresaId === context.empresaId)
          .reverse(),
      };
    }),
    explicarItem: rotas.explicarItem.handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
  };
  return { resolverExclusao, router };
};
