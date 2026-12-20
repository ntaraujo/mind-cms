import {
  eventoDominioIdSchema,
  limiteRemocaoTitularMs,
  pedidoTitularIdSchema,
  somarDiasPrazoTitular,
  type AtenderPedidoTitularEntrada,
  type ContextoAutenticado,
  type CriarPedidoTitularEntrada,
  type PedidoTitular,
  type PrazosTitular,
  type RemoverTitularCliente,
  type ResolucaoExclusaoTitular,
  type PedidoTitularId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import {
  ServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { exigirPlataforma, gravarAuditoria } from "./auditoria";
import { exigirTitularNaoRemovido } from "./exclusao";
import { pedidosTitular } from "./schema";

export class PedidoNaoEncontrado extends Data.TaggedError(
  "PedidoNaoEncontrado",
) {}
export class PedidoJaAtendido extends Data.TaggedError("PedidoJaAtendido") {}

export class FalhaRemocaoTitular extends Data.TaggedError(
  "FalhaRemocaoTitular",
)<{
  readonly causa: Error;
}> {}

type LinhaPedido = typeof pedidosTitular.$inferSelect;
export const pedidoParaContrato = ({
  remocaoConfirmadaEm: _remocaoConfirmadaEm,
  aprovadoPor: _aprovadoPor,
  tentativaAprovacao: _tentativaAprovacao,
  aprovacaoExpiraEm: _aprovacaoExpiraEm,
  ...linha
}: LinhaPedido): PedidoTitular => ({
  ...linha,
  criadoEm: linha.criadoEm.toISOString(),
  prazoEm: linha.prazoEm.toISOString(),
  atendidoEm: linha.atendidoEm === null ? null : linha.atendidoEm.toISOString(),
});

export const criarPedidoTitular = (
  contexto: ContextoAutenticado,
  entrada: CriarPedidoTitularEntrada,
  prazos: PrazosTitular,
) =>
  Effect.gen(function* () {
    const criadoEm = new Date();
    const pedido = {
      id: pedidoTitularIdSchema.parse(crypto.randomUUID()),
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      tipo: entrada.tipo,
      estado: "aberto",
      criadoEm,
      prazoEm: somarDiasPrazoTitular(criadoEm, prazos[entrada.tipo]),
      atendidoEm: null,
      atendidoPor: null,
      remocaoConfirmadaEm: null,
      aprovadoPor: null,
      tentativaAprovacao: null,
      aprovacaoExpiraEm: null,
    } satisfies typeof pedidosTitular.$inferSelect;
    const saida = pedidoParaContrato(pedido);
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* exigirTitularNaoRemovido(transacao, contexto);
        yield* transacao.consultas.insert(pedidosTitular).values(pedido);
        yield* transacao.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "titular.pedido_criado",
          versao: 1,
          empresa: pedido.empresaId,
          ocorridoEm: saida.criadoEm,
          payload: {
            pedidoId: pedido.id,
            usuarioId: pedido.usuarioId,
            tipo: pedido.tipo,
            prazoEm: saida.prazoEm,
          },
        });
      }),
    );
    return saida;
  });

const pedidoParaAtender = (
  transacao: TransacaoComContexto,
  entrada: AtenderPedidoTitularEntrada,
) =>
  Effect.gen(function* () {
    const [atual] = yield* transacao.consultas
      .select()
      .from(pedidosTitular)
      .where(eq(pedidosTitular.id, entrada.pedidoId))
      .for("update");
    if (atual === undefined) return new PedidoNaoEncontrado();
    if (atual.estado === "atendido") return new PedidoJaAtendido();
    return atual;
  });

const erroAtendimento = (
  valor: LinhaPedido | PedidoNaoEncontrado | PedidoJaAtendido,
) => valor instanceof PedidoNaoEncontrado || valor instanceof PedidoJaAtendido;

const concluirAtendimento = (
  transacao: TransacaoComContexto,
  contexto: ContextoAutenticado,
  atual: LinhaPedido,
) =>
  Effect.gen(function* () {
    const agora = new Date();
    const novo = {
      estado: "atendido",
      atendidoEm: agora,
      atendidoPor: atual.tipo === "exclusao" ? null : contexto.usuarioId,
      aprovadoPor: null,
      tentativaAprovacao: null,
      aprovacaoExpiraEm: null,
      ...(atual.tipo === "exclusao" && atual.remocaoConfirmadaEm === null
        ? { usuarioId: null, remocaoConfirmadaEm: agora }
        : {}),
    } satisfies Partial<typeof pedidosTitular.$inferInsert>;
    const saida = pedidoParaContrato({ ...atual, ...novo });
    yield* transacao.consultas
      .update(pedidosTitular)
      .set(novo)
      .where(eq(pedidosTitular.id, atual.id));
    yield* transacao.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "titular.pedido_atendido",
      versao: 1,
      empresa: atual.empresaId,
      ocorridoEm: agora.toISOString(),
      payload: {
        pedidoId: atual.id,
        usuarioId: saida.usuarioId,
        tipo: atual.tipo,
        atendidoEm: agora.toISOString(),
      },
    });
    return saida;
  });

export const verificarPedidoExclusao = (
  contexto: ContextoAutenticado,
  pedidoId: PedidoTitularId,
) =>
  Effect.gen(function* () {
    const recurso = "privacidade.verificarPedidoExclusao";
    yield* exigirPlataforma(contexto, recurso, "composicao_privacidade");
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const [pedido] = yield* transacao.consultas
          .select({
            tipo: pedidosTitular.tipo,
            usuarioId: pedidosTitular.usuarioId,
            aprovadoPor: pedidosTitular.aprovadoPor,
            aprovacaoExpiraEm: pedidosTitular.aprovacaoExpiraEm,
          })
          .from(pedidosTitular)
          .where(eq(pedidosTitular.id, pedidoId));
        const decisao: ResolucaoExclusaoTitular =
          pedido === undefined || pedido.tipo !== "exclusao"
            ? { estado: "invalido" }
            : pedido.usuarioId === null
              ? { estado: "ja_confirmado" }
              : pedido.aprovadoPor !== contexto.usuarioId ||
                  pedido.aprovacaoExpiraEm === null ||
                  pedido.aprovacaoExpiraEm.getTime() <= Date.now()
                ? { estado: "invalido" }
                : { estado: "autorizado", usuarioId: pedido.usuarioId };
        yield* gravarAuditoria(
          transacao,
          contexto,
          {
            acao:
              decisao.estado === "invalido"
                ? "acesso_negado"
                : "leitura_sensivel",
            recurso,
          },
          new Date(),
          "composicao_privacidade",
        );
        return decisao;
      }),
    );
  });

export const atenderPedidoTitular = (
  contexto: ContextoAutenticado,
  entrada: AtenderPedidoTitularEntrada,
  removerTitular: RemoverTitularCliente,
) =>
  Effect.gen(function* () {
    const recurso = "privacidade.atenderPedidoTitular";
    yield* exigirPlataforma(contexto, recurso);
    const banco = yield* ServicoBanco;
    const decisao = yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso },
          new Date(),
          "rota_privacidade",
        );
        const atual = yield* pedidoParaAtender(transacao, entrada);
        if (erroAtendimento(atual)) return atual;
        if (atual.tipo !== "exclusao" || atual.usuarioId === null) {
          return yield* concluirAtendimento(transacao, contexto, atual);
        }
        const tentativaAprovacao = crypto.randomUUID();
        yield* transacao.consultas
          .update(pedidosTitular)
          .set({
            aprovadoPor: contexto.usuarioId,
            tentativaAprovacao,
            aprovacaoExpiraEm: new Date(Date.now() + limiteRemocaoTitularMs),
          })
          .where(eq(pedidosTitular.id, atual.id));
        return { pedidoParaRemover: atual.id, tentativaAprovacao };
      }),
    );
    if (
      decisao instanceof PedidoNaoEncontrado ||
      decisao instanceof PedidoJaAtendido
    ) {
      return yield* decisao;
    }
    if (!("pedidoParaRemover" in decisao)) return decisao;

    yield* Effect.tryPromise({
      try: () => removerTitular({ pedidoId: decisao.pedidoParaRemover }),
      catch: (causa) =>
        new FalhaRemocaoTitular({
          causa:
            causa instanceof Error
              ? causa
              : new Error("Falha de Identidade", { cause: causa }),
        }),
    }).pipe(
      Effect.timeout(limiteRemocaoTitularMs),
      Effect.catchTag("TimeoutError", (causa) =>
        Effect.fail(new FalhaRemocaoTitular({ causa })),
      ),
      Effect.tapError((falha) =>
        banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const doc = yield* tx.consultas
              .update(pedidosTitular)
              .set({
                aprovadoPor: null,
                tentativaAprovacao: null,
                aprovacaoExpiraEm: null,
              })
              .where(
                and(
                  eq(pedidosTitular.id, decisao.pedidoParaRemover),
                  eq(
                    pedidosTitular.tentativaAprovacao,
                    decisao.tentativaAprovacao,
                  ),
                ),
              );
            yield* gravarAuditoria(
              tx,
              contexto,
              {
                acao: "falha_remocao",
                recurso:
                  falha.causa.name === "TimeoutError"
                    ? "privacidade.remocao.prazo"
                    : "privacidade.remocao.falha",
              },
              new Date(),
              "rota_privacidade",
            );
            return doc;
          }),
        ),
      ),
    );
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const atual = yield* pedidoParaAtender(transacao, entrada);
        if (erroAtendimento(atual)) return yield* atual;
        return yield* concluirAtendimento(transacao, contexto, atual);
      }),
    );
  });
