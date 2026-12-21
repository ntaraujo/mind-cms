import type {
  AcaoExpurgoMarcador,
  AgendamentoDuravel,
  EventoDominio,
} from "@mind/contrato";
import { Cause, Effect, Result } from "effect";

import { expurgarMarcador } from "../../modulos/privacidade/exclusao";
import { criarServicoBanco } from "../banco/servico";
import { criarPublicadorFila } from "../eventos/fila";
import type { DesfechoEvento } from "../eventos/publicador";
import { AgendaDuravel } from "./agenda";

interface AmbienteAgendaMind {
  readonly CONEXAO_BANCO: Hyperdrive;
  readonly FILA_EVENTOS: Pick<Queue<EventoDominio>, "sendBatch">;
}

export type AcaoAgendadaMind = AcaoExpurgoMarcador;

export class AgendaMind extends AgendaDuravel<
  AmbienteAgendaMind,
  AcaoAgendadaMind
> {
  protected override async executar({
    acao,
    executarEm,
  }: AgendamentoDuravel<AcaoAgendadaMind>) {
    const { CONEXAO_BANCO, FILA_EVENTOS } = this.env;
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const desfechos: DesfechoEvento[] = [];
          const banco = yield* criarServicoBanco(
            CONEXAO_BANCO.connectionString,
            criarPublicadorFila(FILA_EVENTOS),
            (desfecho) => desfechos.push(desfecho),
          ).pipe(Effect.timeout("30 seconds"));
          switch (acao.tipo) {
            case "privacidade.expurgar_marcador":
              yield* banco.executar(acao, (transacao) =>
                expurgarMarcador(transacao, acao, executarEm).pipe(
                  Effect.timeout("30 seconds"),
                ),
              );
          }
          for (const desfecho of desfechos) {
            if (desfecho.estado === "ja_aceita") continue;
            if (desfecho.estado === "preparacao_falhou") {
              console.error("FalhaPreparacaoPublicacao", {
                eventoId: desfecho.eventoId,
              });
              continue;
            }
            if (desfecho.estado === "prazo_topico") {
              console.error("PrazoPublicacao", {
                eventoId: desfecho.eventoId,
              });
            }
            if (
              desfecho.estado === "publicado" &&
              Result.isFailure(desfecho.publicacao)
            ) {
              const categoria = Cause.isTimeoutError(
                desfecho.publicacao.failure.causa.causa,
              )
                ? "PrazoPublicacao"
                : "FalhaPublicacao";
              console.error(categoria, { eventoId: desfecho.eventoId });
            }
            if (Result.isFailure(desfecho.registro)) {
              const categoria = Cause.isTimeoutError(
                desfecho.registro.failure.causa,
              )
                ? "PrazoRegistroDesfecho"
                : "FalhaRegistroDesfecho";
              console.error(categoria, {
                eventoId: desfecho.eventoId,
              });
            }
          }
        }),
      ),
    );
  }
}
