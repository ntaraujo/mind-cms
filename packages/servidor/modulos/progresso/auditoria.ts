import {
  contrato,
  eventoDominioIdSchema,
  marcaAuditoria,
  type ContextoAutenticado,
} from "@mind/contrato";
import { Effect } from "effect";
import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { FalhaProgresso } from "./portas";

/** As leituras sensíveis de Progresso que o próprio domínio registra. */
type RotaLeituraProgresso =
  | "doAluno"
  | "minhasReflexoes"
  | "meu"
  | "paraRecomendacao"
  | "doCurso"
  | "daAula";

/** O registro da leitura sensível, gravado na transação da própria leitura. */
export const registrarLeituraProgresso = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  rota: RotaLeituraProgresso,
) =>
  tx.registrarEvento({
    id: eventoDominioIdSchema.parse(crypto.randomUUID()),
    tipo: "auditoria.registro_solicitado",
    versao: 1,
    empresa: contexto.empresaId,
    ocorridoEm: new Date().toISOString(),
    payload: {
      usuarioId: contexto.usuarioId,
      acao: "leitura_sensivel",
      recurso: contrato.progresso[rota][marcaAuditoria].recurso,
    },
  });

/** A negativa fica registrada sozinha e falha com o motivo. */
export const auditarNegativaProgresso = (
  banco: BancoComContexto,
  contexto: ContextoAutenticado,
  rota: "doAluno" | "minhasReflexoes",
  negacao: FalhaProgresso,
) =>
  Effect.gen(function* () {
    const politica = contrato.progresso[rota][marcaAuditoria];
    yield* banco
      .executar(contexto, (tx) =>
        tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "auditoria.registro_solicitado",
          versao: 1,
          empresa: contexto.empresaId,
          ocorridoEm: new Date().toISOString(),
          payload: {
            usuarioId: contexto.usuarioId,
            acao: "acesso_negado",
            recurso: politica.recurso,
          },
        }),
      )
      .pipe(
        Effect.mapError(
          (erro) =>
            new AggregateError(
              [negacao, erro],
              "Falha ao auditar acesso negado",
            ),
        ),
      );
    return yield* negacao;
  });
