import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { projetarEvento } from "../../modulos/metricas/projecoes";
import { consumirEventoPrivacidade } from "../../modulos/privacidade/consumidor";
import type { TransacaoComContexto } from "../banco/servico";

export const consumirFatosBase = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    yield* consumirEventoPrivacidade(transacao, evento);
    yield* projetarEvento(transacao.consultas, evento);
  });
