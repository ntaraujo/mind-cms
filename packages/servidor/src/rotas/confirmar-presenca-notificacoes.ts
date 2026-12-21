import { createRouterClient } from "@orpc/server";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import type { DependenciasNotificacoes } from "../../modulos/notificacoes/rotas";
import { criarDefinidores } from "./contexto";

export const criarConfirmarPresencaNotificacoes =
  (
    dependencias: DependenciasAoVivo,
  ): DependenciasNotificacoes["confirmarPresenca"] =>
  (contexto, entrada, signal) => {
    const definidores = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
      servico: () => null,
    });
    const eventos = createRouterClient(
      criarRotasAoVivo(definidores, dependencias),
      { context: { capacidadeServico: null } },
    );
    return eventos.inscrever(entrada, { signal });
  };
