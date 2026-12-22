import { createRouterClient, ORPCError } from "@orpc/server";
import { Effect } from "effect";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import {
  FalhaConfirmacaoPresenca,
  type DependenciasNotificacoes,
} from "../../modulos/notificacoes/rotas";
import { criarDefinidoresAuditados } from "./contexto";

export const criarConfirmarPresencaNotificacoes =
  (
    dependencias: DependenciasAoVivo,
  ): DependenciasNotificacoes["confirmarPresenca"] =>
  (contexto, entrada) => {
    const definidores = criarDefinidoresAuditados(
      {
        autenticado: () => Effect.succeed(contexto),
        chaveApi: () => Effect.succeed(null),
        servico: () => null,
      },
      dependencias.banco,
    );
    const eventos = createRouterClient(
      criarRotasAoVivo(definidores, dependencias),
      { context: { capacidadeServico: null } },
    );
    return Effect.tryPromise({
      try: (signal) => eventos.inscrever(entrada, { signal }),
      catch: (causa) =>
        causa instanceof ORPCError
          ? causa
          : new FalhaConfirmacaoPresenca({ cause: causa }),
    });
  };
