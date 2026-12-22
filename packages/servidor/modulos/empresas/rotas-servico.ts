import {
  marcaAuditoria,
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
    ({ context, errors, signal }) => {
      const auditar = criarClienteAuditoria({
        capacidadeServico: context.capacidadeServico,
      });
      // Fronteira com os clientes oRPC (Promise): a falha sobe com a causa.
      const chamar = <A>(chamada: () => Promise<A>) =>
        Effect.tryPromise({ try: chamada, catch: (causa) => causa });
      const negar = () => {
        const negacao = errors.SEM_PERMISSAO();
        return Effect.tryPromise({
          try: () =>
            auditar({
              acao: "acesso_negado",
              recurso:
                contrato.empresas.pacoteVigentePorFato[marcaAuditoria].recurso,
            }),
          catch: (causa) =>
            new ORPCError("INTERNAL_SERVER_ERROR", {
              cause: new FalhaNegacaoAuditada(
                negacao,
                new ORPCError("FALHA_AUDITORIA_LOCAL", { cause: causa }),
              ),
            }),
        }).pipe(Effect.andThen(Effect.fail(negacao)));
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
      const capacidade = context.capacidadeServico;
      return Effect.runPromise(
        Effect.gen(function* () {
          if (!permitido || capacidade === null) return yield* negar();
          const vinculo = yield* chamar(() =>
            criarClienteVinculo({ capacidadeServico: capacidade })(),
          );
          if (vinculo.situacao === "ausente") return yield* negar();
          yield* chamar(() =>
            auditar({
              acao: "leitura_sensivel",
              recurso:
                contrato.empresas.pacoteVigentePorFato[marcaAuditoria].recurso,
            }),
          );
          const tx = transacaoDaCapacidade(capacidade);
          if (
            tx === null ||
            "escopo" in tx.contexto ||
            tx.contexto.empresaId !== vinculo.empresaId
          )
            return yield* negar();
          return yield* obterPacoteVigente(tx, vinculo.empresaId).pipe(
            tx.noNivelAtual,
            Effect.catchIf(
              (erro) => erro instanceof EmpresaNaoEncontrada,
              (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
            ),
          );
        }),
        { signal },
      );
    },
  );
