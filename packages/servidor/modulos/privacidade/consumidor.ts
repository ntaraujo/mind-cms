import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { auditarEvento } from "./auditoria";
import { excluirTitular, expurgarMarcador } from "./exclusao";

export const consumirEventoPrivacidade = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    switch (evento.tipo) {
      case "auditoria.registro_solicitado": {
        yield* auditarEvento(transacao, evento);
        return;
      }
      case "usuario.removido":
        yield* excluirTitular(transacao, evento);
        return;
      case "privacidade.marcador_expirou":
        yield* expurgarMarcador(transacao, evento);
        return;
      default:
        return;
    }
  });
