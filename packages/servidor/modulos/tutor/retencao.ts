import type { TransacaoComContexto } from "../../src/banco/servico";
import type { AgendamentoRetencaoTutor } from "./portas";

export const registrarRetencaoTutor = (
  tx: TransacaoComContexto,
  { expiraEm, empresaId, usuarioId, conversaId }: AgendamentoRetencaoTutor,
) =>
  tx.registrarAgendamento({
    executarEm: expiraEm,
    acao: { tipo: "tutor.expirar", empresaId, usuarioId, conversaId },
  });
