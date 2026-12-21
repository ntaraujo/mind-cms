import type { QuestionarioBemEstar } from "@mind/contrato";
import { bemEstarQuestionarios } from "../../servidor/modulos/bem-estar/schema";
import type {
  BancoComContexto,
  ContextoBanco,
} from "../../servidor/src/banco/servico";
import { gravarFontesTutor } from "./fontes-tutor";

export const criarCapacidadeCarga = (banco: BancoComContexto) => ({
  gravarQuestionario: (
    contexto: ContextoBanco,
    questionario: QuestionarioBemEstar,
  ) =>
    banco.executar(contexto, (tx) =>
      tx.consultas.insert(bemEstarQuestionarios).values({
        empresaId: contexto.empresaId,
        id: questionario.id,
        questionario,
      }),
    ),
  gravarIndiceTutor: (
    contexto: ContextoBanco,
    fontes: Parameters<typeof gravarFontesTutor>[1],
  ) => banco.executar(contexto, (tx) => gravarFontesTutor(tx, fontes)),
});
