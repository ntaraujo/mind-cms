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

import type { criarDefinidores, ResolvedorContextos } from "./contexto";
import { pacoteDaEmpresa, type EmpresasMock } from "./empresas";

export const criarMockPacoteVigentePorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  empresas: EmpresasMock,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
  autenticar: ResolvedorContextos["servico"],
) =>
  comServico(contrato.empresas.pacoteVigentePorFato).handler(
    ({ context, errors }) => {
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
      return Effect.runPromise(
        Effect.gen(function* () {
          if (!permitido) return yield* negar();
          const vinculo = yield* chamar(() =>
            criarClienteVinculo({
              capacidadeServico: context.capacidadeServico,
            })(),
          );
          if (vinculo.situacao === "ausente") return yield* negar();
          yield* chamar(() =>
            auditar({
              acao: "leitura_sensivel",
              recurso:
                contrato.empresas.pacoteVigentePorFato[marcaAuditoria].recurso,
            }),
          );
          const capacidade = context.capacidadeServico;
          if (capacidade === null || autenticar(capacidade) === null)
            return yield* negar();
          const empresa = empresas.get(vinculo.empresaId);
          if (empresa === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          return pacoteDaEmpresa(empresa.pacote);
        }),
      );
    },
  );
