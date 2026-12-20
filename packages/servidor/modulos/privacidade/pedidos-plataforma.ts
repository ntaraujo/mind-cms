import type {
  ContextoAutenticado,
  FiltroPedidosTitular,
  ResumoPedidoTitular,
} from "@mind/contrato";
import { desc, eq } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { exigirPlataforma, gravarAuditoria } from "./auditoria";
import { pedidosTitular } from "./schema";

const recurso = "privacidade.listarPedidosTitular";

export const listarPedidosTitular = (
  contexto: ContextoAutenticado,
  { estado }: FiltroPedidosTitular,
) =>
  Effect.gen(function* () {
    yield* exigirPlataforma(contexto, recurso);
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* gravarAuditoria(
          transacao,
          contexto,
          { acao: "leitura_sensivel", recurso },
          new Date(),
          "rota_privacidade",
        );
        const linhas = yield* transacao.consultas
          .select({
            id: pedidosTitular.id,
            empresaId: pedidosTitular.empresaId,
            tipo: pedidosTitular.tipo,
            estado: pedidosTitular.estado,
            criadoEm: pedidosTitular.criadoEm,
            prazoEm: pedidosTitular.prazoEm,
            atendidoEm: pedidosTitular.atendidoEm,
          })
          .from(pedidosTitular)
          .where(
            estado === null ? undefined : eq(pedidosTitular.estado, estado),
          )
          .orderBy(desc(pedidosTitular.criadoEm), desc(pedidosTitular.id));
        const pedidos: readonly ResumoPedidoTitular[] = linhas.map((linha) => ({
          ...linha,
          criadoEm: linha.criadoEm.toISOString(),
          prazoEm: linha.prazoEm.toISOString(),
          atendidoEm:
            linha.atendidoEm === null ? null : linha.atendidoEm.toISOString(),
        }));
        return { pedidos };
      }),
    );
  });
