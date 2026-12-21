import {
  contrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { EmpresaNaoEncontrada, obterPacoteVigente } from "./operacoes";

export const criarRotaPacoteVigentePorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) =>
  comServico(contrato.empresas.pacoteVigentePorFato).handler(
    async ({ context, errors, signal }) => {
      const auditar = criarClienteAuditoria({
        capacidadeServico: context.capacidadeServico,
      });
      const negar = () => {
        const negacao = errors.SEM_PERMISSAO();
        return Effect.runPromise(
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
          }).pipe(Effect.andThen(Effect.fail(negacao))),
        );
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
      if (!permitido || context.capacidadeServico === null) return negar();

      const vinculo = await criarClienteVinculo({
        capacidadeServico: context.capacidadeServico,
      })();
      if (vinculo.situacao === "ausente") return negar();

      await auditar({
        acao: "leitura_sensivel",
        recurso: "empresas.pacoteVigentePorFato",
      });

      const tx = transacaoDaCapacidade(context.capacidadeServico);
      if (
        tx === null ||
        "escopo" in tx.contexto ||
        tx.contexto.empresaId !== vinculo.empresaId
      )
        return negar();
      return Effect.runPromise(
        obterPacoteVigente(tx, vinculo.empresaId).pipe(
          Effect.catchIf(
            (erro) => erro instanceof EmpresaNaoEncontrada,
            (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
          ),
        ),
        { signal },
      );
    },
  );
