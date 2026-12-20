import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { consumirFatosBase } from "./composicao-base";
import type { DependenciasPresencaProgresso } from "../../modulos/progresso/dependencias";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";
import { registrarRecebimentos } from "./consumidor";

export const consumirEventosComProgresso = <E, R>(
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
  presenca: DependenciasPresencaProgresso,
  aposCommit: (evento: EventoDominio) => Effect.Effect<void, E, R>,
) =>
  registrarRecebimentos(
    corpos,
    (transacao, evento) =>
      Effect.gen(function* () {
        yield* consumirFatosBase(transacao, evento);
        if (evento.tipo === "presenca.registrada") {
          // O recibo conserva a partição RLS já existente. A autorização do
          // alvo é de Identidade; a partição não representa ator nem sessão.
          yield* progresso.consumirPresenca(transacao, evento, presenca);
        }
      }),
    aposCommit,
  );
