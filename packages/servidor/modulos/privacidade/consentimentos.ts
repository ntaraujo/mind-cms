import {
  consentimentoIdSchema,
  type Consentimento,
  type ContextoAutenticado,
  type RegistrarConsentimentoEntrada,
} from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import { exigirTitularNaoRemovido } from "./exclusao";
import { consentimentos } from "./schema";

export const registrarConsentimento = (
  contexto: ContextoAutenticado,
  entrada: RegistrarConsentimentoEntrada,
) =>
  Effect.gen(function* () {
    const registro = {
      ...entrada,
      id: consentimentoIdSchema.parse(crypto.randomUUID()),
      usuarioId: contexto.usuarioId,
      empresaId: contexto.empresaId,
      registradoEm: new Date(),
    } satisfies typeof consentimentos.$inferInsert;
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* exigirTitularNaoRemovido(transacao, contexto);
        yield* transacao.consultas.insert(consentimentos).values(registro);
      }),
    );
    return {
      ...registro,
      registradoEm: registro.registradoEm.toISOString(),
    } satisfies Consentimento;
  });
