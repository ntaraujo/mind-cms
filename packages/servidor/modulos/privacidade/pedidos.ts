import {
  eventoDominioIdSchema,
  pedidoTitularIdSchema,
  somarDiasPrazoTitular,
  type AtenderPedidoTitularEntrada,
  type ContextoAutenticado,
  type CriarPedidoTitularEntrada,
  type PedidoTitular,
  type PrazosTitular,
} from "@mind/contrato";
import { eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { exigirPlataforma, gravarAuditoria } from "./auditoria";
import { exigirTitularNaoRemovido } from "./exclusao";
import { pedidosTitular } from "./schema";

export class PedidoNaoEncontrado extends Data.TaggedError(
  "PedidoNaoEncontrado",
) {}
export class PedidoJaAtendido extends Data.TaggedError("PedidoJaAtendido") {}

const paraContrato = (
  linha: typeof pedidosTitular.$inferSelect,
): PedidoTitular => ({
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
    } satisfies typeof pedidosTitular.$inferSelect;
    const saida = paraContrato(pedido);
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

export const atenderPedidoTitular = (
  contexto: ContextoAutenticado,
  entrada: AtenderPedidoTitularEntrada,
) =>
  Effect.gen(function* () {
    const recurso = "privacidade.atenderPedidoTitular";
    yield* exigirPlataforma(contexto, recurso);
    const banco = yield* ServicoBanco;
    const resultado = yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const agora = new Date();
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso },
          agora,
          "rota_privacidade",
        );
        const [atual] = yield* transacao.consultas
          .select()
          .from(pedidosTitular)
          .where(eq(pedidosTitular.id, entrada.pedidoId))
          .for("update");
        if (atual === undefined) {
          return new PedidoNaoEncontrado();
        }

        if (atual.estado === "atendido") {
          return new PedidoJaAtendido();
        }

        const novo = {
          estado: "atendido",
          atendidoEm: agora,
          atendidoPor: contexto.usuarioId,
        } satisfies Partial<typeof pedidosTitular.$inferInsert>;
        const saida = paraContrato({ ...atual, ...novo });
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
            usuarioId: atual.usuarioId,
            tipo: atual.tipo,
            atendidoEm: agora.toISOString(),
          },
        });
        return saida;
      }),
    );
    if (
      resultado instanceof PedidoNaoEncontrado ||
      resultado instanceof PedidoJaAtendido
    ) {
      return yield* resultado;
    }
    return resultado;
  });
