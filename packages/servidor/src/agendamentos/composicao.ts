import type {
  AcaoExpurgoMarcador,
  AgendamentoDuravel,
  EventoDominio,
  TutorExpiracao,
} from "@mind/contrato";
import { Effect } from "effect";

import { expurgarMarcador } from "../../modulos/privacidade/exclusao";
import { apagarConversaExpirada } from "../../modulos/tutor/repositorio";
import { criarServicoBanco, ServicoBanco } from "../banco/servico";
import { criarPublicadorFila } from "../eventos/fila";
import { criarReceptorDesfechos } from "../eventos/publicador";
import { AgendaDuravel } from "./agenda";

interface AmbienteAgendaMind {
  readonly CONEXAO_BANCO: Hyperdrive;
  readonly FILA_EVENTOS: Pick<Queue<EventoDominio>, "sendBatch">;
}

export type AcaoAgendadaMind = AcaoExpurgoMarcador | TutorExpiracao;

export class AgendaMind extends AgendaDuravel<
  AmbienteAgendaMind,
  AcaoAgendadaMind
> {
  protected override async executar({
    acao,
    executarEm,
  }: AgendamentoDuravel<AcaoAgendadaMind>) {
    const { CONEXAO_BANCO, FILA_EVENTOS } = this.env;
    const receptor = criarReceptorDesfechos();
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const banco = yield* criarServicoBanco(
            CONEXAO_BANCO.connectionString,
            criarPublicadorFila(FILA_EVENTOS),
            receptor.receber,
          ).pipe(Effect.timeout("30 seconds"));
          switch (acao.tipo) {
            case "privacidade.expurgar_marcador":
              yield* banco.executar(acao, (transacao) =>
                expurgarMarcador(transacao, acao, executarEm).pipe(
                  Effect.timeout("30 seconds"),
                ),
              );
              break;
            case "tutor.expirar":
              yield* apagarConversaExpirada({
                empresaId: acao.empresaId,
                usuarioId: acao.usuarioId,
                conversaId: acao.conversaId,
                expiraEm: executarEm,
              }).pipe(Effect.provideService(ServicoBanco, banco));
          }
        }),
      ).pipe(Effect.ensuring(Effect.sync(receptor.decidir))),
    );
  }
}
