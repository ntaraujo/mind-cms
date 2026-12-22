import {
  contrato,
  eventoDominioIdSchema,
  marcaAuditoria,
  type ContextoAutenticado,
} from "@mind/contrato";
import { Effect } from "effect";
import type { BancoComContexto } from "../../src/banco/servico";
import type { FalhaProgresso } from "./portas";

export const auditarLeituraProgresso = (
  banco: BancoComContexto,
  contexto: ContextoAutenticado,
  rota: "doAluno" | "minhasReflexoes",
  negacao: FalhaProgresso | null,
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
            acao: negacao === null ? "leitura_sensivel" : "acesso_negado",
            recurso: politica.recurso,
          },
        }),
      )
      .pipe(
        Effect.mapError((erro) =>
          negacao === null
            ? erro
            : new AggregateError(
                [negacao, erro],
                "Falha ao auditar acesso negado",
              ),
        ),
      );
    if (negacao !== null) return yield* negacao;
  });
