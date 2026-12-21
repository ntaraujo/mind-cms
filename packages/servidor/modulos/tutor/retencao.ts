import type { AgendamentoDuravel, TutorExpiracao } from "@mind/contrato";
import { Effect } from "effect";

import { FalhaFronteiraTutor } from "./fluxo";
import type { AgendamentoRetencaoTutor } from "./portas";

type IdentificadorTutor = Omit<TutorExpiracao, "tipo">;

export interface AgendaTutor {
  getByName(nome: string): {
    agendar(agendamento: AgendamentoDuravel<TutorExpiracao>): Promise<void>;
    cancelar(): Promise<void>;
  };
}

const nomeAlarme = ({ empresaId, usuarioId, conversaId }: IdentificadorTutor) =>
  JSON.stringify(["tutor.expirar", empresaId, usuarioId, conversaId]);

export const agendarRetencaoTutor = (
  binding: AgendaTutor,
  { expiraEm, ...registro }: AgendamentoRetencaoTutor,
) =>
  Effect.tryPromise({
    try: () =>
      binding.getByName(nomeAlarme(registro)).agendar({
        acao: { tipo: "tutor.expirar", ...registro },
        executarEm: expiraEm,
      }),
    catch: (causa) => new FalhaFronteiraTutor({ fronteira: "retencao", causa }),
  });

export const cancelarRetencaoTutor = (
  binding: AgendaTutor,
  registro: IdentificadorTutor,
) =>
  Effect.tryPromise({
    try: () => binding.getByName(nomeAlarme(registro)).cancelar(),
    catch: (causa) => new FalhaFronteiraTutor({ fronteira: "retencao", causa }),
  });
