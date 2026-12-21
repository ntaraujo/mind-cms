import {
  contrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { criarDefinidores } from "./contexto";
import type { EmpresasMock } from "./empresas";

export const criarMockPacoteVigentePorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  empresas: EmpresasMock,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) =>
  comServico(contrato.empresas.pacoteVigentePorFato).handler(
    async ({ context, errors }) => {
      const auditar = criarClienteAuditoria({
        capacidadeServico: context.capacidadeServico,
      });
      const negar = async () => {
        const negacao = errors.SEM_PERMISSAO();
        await Effect.runPromise(
          Effect.tryPromise({
            try: () =>
              auditar({
                acao: "acesso_negado",
                recurso: "empresas.pacoteVigentePorFato",
              }),
            catch: (causa) =>
              new ORPCError("INTERNAL_SERVER_ERROR", {
                cause: new FalhaNegacaoAuditada(
                  negacao,
                  new ORPCError("FALHA_AUDITORIA_LOCAL", { cause: causa }),
                ),
              }),
          }),
        );
        throw negacao;
      };
      const permitido =
        (context.servico === "progresso" &&
          context.fato.tipo === "presenca.registrada") ||
        (context.servico === "notificacoes" &&
          context.fato.tipo === "aula.concluida") ||
        (context.servico === "recomendacao" &&
          (context.fato.tipo === "matricula.criada" ||
            context.fato.tipo === "aula.concluida" ||
            context.fato.tipo === "curso.concluido" ||
            context.fato.tipo === "trilha.concluida" ||
            context.fato.tipo === "sinal.recebido"));
      if (!permitido) return negar();

      const vinculo = await criarClienteVinculo({
        capacidadeServico: context.capacidadeServico,
      })();
      if (vinculo.situacao === "ausente") return negar();
      await auditar({
        acao: "leitura_sensivel",
        recurso: "empresas.pacoteVigentePorFato",
      });
      const empresa = empresas.get(vinculo.empresaId);
      if (empresa === undefined) throw errors.NAO_ENCONTRADO();
      return empresa.pacote;
    },
  );
