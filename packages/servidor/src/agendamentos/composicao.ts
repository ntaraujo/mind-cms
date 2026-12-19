import type {
  AgendamentoDuravel,
  EventoDominio,
  TutorExpiracao,
} from "@mind/contrato";
import { Effect } from "effect";

import { apagarConversaExpirada } from "../../modulos/tutor/repositorio";
import { ServicoBanco, criarServicoBanco } from "../banco/servico";
import { criarPublicadorFila } from "../eventos/fila";
import { AgendaDuravel } from "./agenda";

interface AmbienteAgendaMind {
  readonly CONEXAO_BANCO: Hyperdrive;
  readonly FILA_EVENTOS: Pick<Queue<EventoDominio>, "sendBatch">;
}

export type AcaoAgendadaMind = TutorExpiracao;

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
          const banco = yield* criarServicoBanco(
            CONEXAO_BANCO.connectionString,
            criarPublicadorFila(FILA_EVENTOS),
          );
          switch (acao.tipo) {
            case "tutor.expirar":
              yield* apagarConversaExpirada({
                ...acao,
                expiraEm: executarEm,
              }).pipe(Effect.provideService(ServicoBanco, banco));
          }
        }),
      ).pipe(Effect.timeout("30 seconds")),
    );
  }
}
